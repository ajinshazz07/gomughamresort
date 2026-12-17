import "server-only";
import { createAdminClient } from "@/server/supabase/admin";
import type { Json } from "@/types/database";
import { adapterFor, connectionSecret } from "./adapters";
import { OtaConfigError, OtaPayloadError } from "./ota-errors";

export type OtaWebhookResult = {
  status: number;
  body: { received: number; results: { externalEventId: string; status: string; outcome: string }[] } | { error: string };
};

/** Deadlock / serialization failure: two events can rarely meet on the same nights. */
const RETRYABLE = new Set(["40P01", "40001"]);

/**
 * Applies one stored event through `ota_apply_reservation` and returns its outcome. Also used by the admin
 * "Retry" action. Throws only when the database itself fails, so the caller answers 5xx and the provider retries.
 */
export async function applyOtaEvent(eventId: string): Promise<{ status: string; outcome: string; bookingId: string | null }> {
  const call = () => createAdminClient().rpc("ota_apply_reservation", { p_event_id: eventId });
  let { data, error } = await call();
  if (error && RETRYABLE.has(error.code)) ({ data, error } = await call());
  if (error) throw new Error(`ota_apply_reservation failed (${error.code})`);
  const row = data?.[0];
  if (!row) throw new Error("ota_apply_reservation returned nothing");
  return { status: row.status, outcome: row.outcome, bookingId: row.booking_id };
}

const fail = (status: number, error: string): OtaWebhookResult => ({ status, body: { error } });

/**
 * One inbound channel manager message: find the connection, check the signature over the raw body, store each
 * event once and apply it. Answers 200 as soon as events are stored, even when one cannot be applied (it is
 * kept as `failed` for staff), so a provider never retries a bad event forever.
 */
export async function handleOtaWebhook(provider: string, rawBody: string, headers: Headers): Promise<OtaWebhookResult> {
  let adapter;
  try {
    adapter = adapterFor(provider);
  } catch (e) {
    if (e instanceof OtaConfigError) return fail(404, "Unknown channel manager.");
    throw e;
  }

  const propertyId = adapter.propertyIdFrom(rawBody);
  if (!propertyId) return fail(400, "Unreadable payload.");

  const admin = createAdminClient();
  const { data: conn, error: connError } = await admin
    .from("ota_connections")
    .select("id, secret_reference")
    .eq("provider", provider)
    .eq("property_external_id", propertyId)
    .maybeSingle();
  if (connError) throw new Error(`ota connection lookup failed (${connError.code})`);
  if (!conn) return fail(404, "Unknown property.");

  let secret: string;
  try {
    secret = connectionSecret(conn.secret_reference);
  } catch (e) {
    if (e instanceof OtaConfigError) return fail(500, "This connection is not configured.");
    throw e;
  }
  if (!adapter.webhookSignatureOk(rawBody, headers, secret)) return fail(401, "Invalid signature.");

  let events;
  try {
    events = adapter.parseEvents(rawBody);
  } catch (e) {
    if (e instanceof OtaPayloadError) return fail(400, "Unreadable payload.");
    throw e;
  }

  const results: { externalEventId: string; status: string; outcome: string }[] = [];
  for (const event of events) {
    if ("invalid" in event) {
      // Store the unusable event for staff, once; the message as a whole is still answered 200.
      const { error } = await admin
        .from("ota_events")
        .upsert(
          { connection_id: conn.id, external_event_id: event.externalEventId, event_type: "invalid", payload: (event.raw ?? {}) as NonNullable<Json>, processing_status: "failed", outcome: event.reason.slice(0, 200), processed_at: new Date().toISOString() },
          { onConflict: "connection_id,external_event_id", ignoreDuplicates: true },
        );
      if (error) throw new Error(`ota event insert failed (${error.code})`);
      results.push({ externalEventId: event.externalEventId, status: "failed", outcome: event.reason });
      continue;
    }
    const { data: inserted, error } = await admin
      .from("ota_events")
      .upsert(
        { connection_id: conn.id, external_event_id: event.externalEventId, event_type: event.kind, payload: event as unknown as NonNullable<Json> },
        { onConflict: "connection_id,external_event_id", ignoreDuplicates: true },
      )
      .select("id");
    if (error) throw new Error(`ota event insert failed (${error.code})`);

    let eventId = inserted?.[0]?.id;
    if (!eventId) {
      // Seen before. If its first delivery stored it but never applied it (a crash), apply it now.
      const { data: seen, error: seenError } = await admin
        .from("ota_events")
        .select("id, processing_status, outcome")
        .eq("connection_id", conn.id)
        .eq("external_event_id", event.externalEventId)
        .single();
      if (seenError) throw new Error(`ota event lookup failed (${seenError.code})`);
      if (seen.processing_status !== "received") {
        results.push({ externalEventId: event.externalEventId, status: "duplicate", outcome: seen.outcome ?? "Already received." });
        continue;
      }
      eventId = seen.id;
    }
    const applied = await applyOtaEvent(eventId);
    results.push({ externalEventId: event.externalEventId, status: applied.status, outcome: applied.outcome });
  }
  return { status: 200, body: { received: events.length, results } };
}
