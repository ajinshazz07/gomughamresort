import { createHmac, randomUUID } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import type { OtaReservationEvent } from "@/features/ota/schemas/reservation-schema";
import { resortDate, shortId } from "./rooms";
import { serviceClient } from "./supabase-admin";

export type TestConnection = { id: string; provider: string; propertyId: string; secretRef: string };

/** A connection to the fake channel manager. `OTA_FAKE_SECRET` must be set in `.env.docker.local`. */
export async function createTestConnection(
  opts: { provider?: string; secretRef?: string; status?: "active" | "paused" } = {},
): Promise<TestConnection> {
  const provider = opts.provider ?? "fake";
  const secretRef = opts.secretRef ?? "OTA_FAKE_SECRET";
  if (!process.env[secretRef]) throw new Error(`${secretRef} is not set; add it to .env.docker.local`);
  const propertyId = `PROP-${shortId()}${Date.now()}`;
  const { data, error } = await serviceClient()
    .from("ota_connections")
    .insert({ provider, name: `Test CM ${shortId()}`, property_external_id: propertyId, secret_reference: secretRef, status: opts.status ?? "active" })
    .select("id")
    .single();
  if (error || !data) throw error ?? new Error("connection insert failed");
  return { id: data.id, provider, propertyId, secretRef };
}

export async function mapRoom(conn: TestConnection, roomTypeId: string, ratePlanId: string, extRoom: string, extRate: string) {
  const { error } = await serviceClient()
    .from("ota_mappings")
    .insert({ connection_id: conn.id, room_type_id: roomTypeId, rate_plan_id: ratePlanId, external_room_id: extRoom, external_rate_id: extRate });
  if (error) throw error;
}

/** A valid internal-format event; override what the test cares about. */
export function otaEvent(partial: Partial<OtaReservationEvent> = {}): OtaReservationEvent {
  return {
    externalEventId: `EV-${randomUUID()}`,
    kind: "new",
    externalReservationId: `BC-${shortId()}`,
    channel: "booking_com",
    occurredAt: new Date().toISOString(),
    externalRoomId: "R1",
    externalRateId: "P1",
    checkIn: resortDate(10),
    checkOut: resortDate(12),
    rooms: 1,
    adults: 2,
    children: 0,
    guest: { name: "Asha Nair", email: "asha@example.test", phone: null },
    totalMinor: 1_000_000,
    taxMinor: 0,
    currency: "INR",
    paymentModel: "ota_collect",
    ...partial,
  };
}

export function otaBody(conn: TestConnection, events: OtaReservationEvent[]): string {
  return JSON.stringify({ propertyId: conn.propertyId, events });
}

export function signOta(body: string, secret = process.env.OTA_FAKE_SECRET!): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

/** Posts a signed webhook for the connection (or with `signature` / a raw `body` when given). */
export function sendOtaWebhook(
  request: APIRequestContext,
  conn: TestConnection,
  events: OtaReservationEvent[],
  opts: { signature?: string; body?: string } = {},
) {
  const body = opts.body ?? otaBody(conn, events);
  return request.post(`/api/ota/webhook/${conn.provider}`, {
    headers: { "content-type": "application/json", "x-ota-signature": opts.signature ?? signOta(body) },
    data: body,
  });
}

export async function otaBooking(conn: TestConnection, externalReservationId: string) {
  const { data, error } = await serviceClient()
    .from("bookings")
    .select("id, reference, status, source_id, check_in, check_out, overbooked, total_minor")
    .eq("ota_connection_id", conn.id)
    .eq("external_reservation_id", externalReservationId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function otaEventRow(conn: TestConnection, externalEventId: string) {
  const { data, error } = await serviceClient()
    .from("ota_events")
    .select("id, processing_status, outcome, attempts")
    .eq("connection_id", conn.id)
    .eq("external_event_id", externalEventId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Calls the outbound worker as the database cron would. */
export function callWorker(request: APIRequestContext, secret: string | null = process.env.OTA_WORKER_SECRET!) {
  return request.post("/api/ota/worker", { headers: secret === null ? {} : { "x-ota-worker-secret": secret } });
}

/** Runs the worker until nothing is due, so a test starts without other tests' leftover rows. */
export async function drainWorker(request: APIRequestContext) {
  for (let i = 0; i < 10; i++) {
    const body = await (await callWorker(request)).json();
    if (body.claimed === 0) return;
  }
}

/** A signed-in staff member's access token (works as `Authorization: Bearer`). */
export async function staffAccessToken(role: "front_desk" | "manager" | "admin") {
  const { createTestUser } = await import("./users");
  const { createClient } = await import("@supabase/supabase-js");
  const user = await createTestUser({ role });
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email: user.email, password: user.password });
  if (error || !data.session) throw error ?? new Error("staff sign-in failed");
  return { ...user, accessToken: data.session.access_token };
}

export async function syncRows(conn: TestConnection) {
  const { data, error } = await serviceClient()
    .from("ota_sync_logs")
    .select("id, action, status, retry_count, date_from, date_to, request_summary, response_summary")
    .eq("connection_id", conn.id)
    .order("created_at");
  if (error) throw error;
  return data;
}
