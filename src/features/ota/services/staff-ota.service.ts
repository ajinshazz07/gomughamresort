import "server-only";
import { z } from "zod";
import { UserFacingError } from "@/shared/lib/action-error";
import { plural } from "@/shared/lib/format";
import { todayInResort } from "@/shared/lib/date-range";
import { createClient } from "@/server/supabase/server";
import type { Db } from "@/server/supabase/request";
import { requirePermission } from "@/features/auth/services/session";
import { logAdminAction } from "@/server/audit/audit.service";
import { applyOtaEvent } from "./webhook-processor.service";
import { runSyncBatch } from "./sync-worker.service";

// Staff side of Phase 6. Reads and the connection and mapping writes use the staff session (RLS: ota.view for
// reads, ota.manage for writes). Queueing a sync and retrying go through functions that check ota.sync.

export const OTA_PAGE_SIZE = 50;

export type ConnectionView = { id: string; name: string; provider: string; propertyId: string; status: "active" | "paused"; lastSyncAt: string | null };
export type MappingView = { id: string; connectionName: string; roomTypeName: string; ratePlanName: string; externalRoomId: string; externalRateId: string };
export type EventView = { id: string; receivedAt: string; type: string; reservation: string; status: string; outcome: string | null; bookingReference: string | null };
export type SyncView = {
  id: string; connectionName: string; action: "availability" | "rates"; roomTypeName: string; ratePlanName: string | null;
  dateFrom: string; dateTo: string; status: string; retryCount: number; response: string | null;
};
export type OverbookedView = { id: string; reference: string; guestName: string | null; checkIn: string; checkOut: string };
export type AttentionCounts = { events: number; syncs: number; overbooked: number; total: number };

async function db(): Promise<Db> {
  return (await createClient()) as unknown as Db;
}

function fail(what: string, error: { message: string }): never {
  throw new Error(`${what} failed: ${error.message}`);
}

export async function otaAttentionCounts(): Promise<AttentionCounts> {
  await requirePermission("ota.view");
  const client = await db();
  const [events, syncs, overbooked] = await Promise.all([
    client.from("ota_events").select("id", { count: "exact", head: true }).eq("processing_status", "failed"),
    client.from("ota_sync_logs").select("id", { count: "exact", head: true }).eq("status", "failed"),
    client.from("bookings").select("id", { count: "exact", head: true }).eq("overbooked", true).neq("status", "cancelled").gte("check_out", todayInResort()),
  ]);
  for (const r of [events, syncs, overbooked]) if (r.error) fail("ota attention count", r.error);
  const e = events.count ?? 0, s = syncs.count ?? 0, o = overbooked.count ?? 0;
  return { events: e, syncs: s, overbooked: o, total: e + s + o };
}

/** Upcoming or current stays accepted from an OTA with no room left (ota.view). */
export async function overbookedUpcomingCount(): Promise<number> {
  await requirePermission("ota.view");
  const { count, error } = await (await db())
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("overbooked", true)
    .neq("status", "cancelled")
    .gte("check_out", todayInResort());
  if (error) fail("overbooked count", error);
  return count ?? 0;
}

export async function listConnections(): Promise<ConnectionView[]> {
  await requirePermission("ota.view");
  const { data, error } = await (await db())
    .from("ota_connections")
    .select("id, name, provider, property_external_id, status, last_sync_at")
    .order("created_at", { ascending: false });
  if (error) fail("ota connections lookup", error);
  return (data ?? []).map((c) => ({
    id: c.id, name: c.name, provider: c.provider, propertyId: c.property_external_id, status: c.status as ConnectionView["status"], lastSyncAt: c.last_sync_at,
  }));
}

export async function listMappings(): Promise<MappingView[]> {
  await requirePermission("ota.view");
  const { data, error } = await (await db())
    .from("ota_mappings")
    .select("id, external_room_id, external_rate_id, ota_connections(name), room_types(name), rate_plans(name)")
    .order("created_at", { ascending: false });
  if (error) fail("ota mappings lookup", error);
  type Row = { id: string; external_room_id: string; external_rate_id: string; ota_connections: { name: string } | null; room_types: { name: string } | null; rate_plans: { name: string } | null };
  return (data as unknown as Row[]).map((m) => ({
    id: m.id, connectionName: m.ota_connections?.name ?? "—", roomTypeName: m.room_types?.name ?? "—", ratePlanName: m.rate_plans?.name ?? "—",
    externalRoomId: m.external_room_id, externalRateId: m.external_rate_id,
  }));
}

export async function listEvents(f: { attention?: boolean }): Promise<EventView[]> {
  await requirePermission("ota.view");
  let query = (await db()).from("ota_events").select("id, received_at, event_type, processing_status, outcome, payload, bookings(reference)");
  if (f.attention) query = query.eq("processing_status", "failed");
  const { data, error } = await query.order("received_at", { ascending: false }).limit(OTA_PAGE_SIZE);
  if (error) fail("ota events lookup", error);
  type Row = { id: string; received_at: string; event_type: string; processing_status: string; outcome: string | null; payload: { externalReservationId?: string } | null; bookings: { reference: string } | null };
  return (data as unknown as Row[]).map((e) => ({
    id: e.id, receivedAt: e.received_at, type: e.event_type, reservation: e.payload?.externalReservationId ?? "—", status: e.processing_status,
    outcome: e.outcome, bookingReference: e.bookings?.reference ?? null,
  }));
}

export async function listSyncLogs(f: { attention?: boolean }): Promise<SyncView[]> {
  await requirePermission("ota.view");
  let query = (await db())
    .from("ota_sync_logs")
    .select("id, action, date_from, date_to, status, retry_count, response_summary, ota_connections(name), room_types(name), rate_plans(name)");
  if (f.attention) query = query.eq("status", "failed");
  const { data, error } = await query.order("created_at", { ascending: false }).limit(OTA_PAGE_SIZE);
  if (error) fail("ota sync log lookup", error);
  type Row = {
    id: string; action: SyncView["action"]; date_from: string; date_to: string; status: string; retry_count: number; response_summary: string | null;
    ota_connections: { name: string } | null; room_types: { name: string } | null; rate_plans: { name: string } | null;
  };
  return (data as unknown as Row[]).map((s) => ({
    id: s.id, connectionName: s.ota_connections?.name ?? "—", action: s.action, roomTypeName: s.room_types?.name ?? "—", ratePlanName: s.rate_plans?.name ?? null,
    dateFrom: s.date_from, dateTo: s.date_to, status: s.status, retryCount: s.retry_count, response: s.response_summary,
  }));
}

export async function listOverbooked(): Promise<OverbookedView[]> {
  await requirePermission("ota.view");
  const { data, error } = await (await db())
    .from("bookings")
    .select("id, reference, guest_name, check_in, check_out")
    .eq("overbooked", true)
    .neq("status", "cancelled")
    .gte("check_out", todayInResort())
    .order("check_in")
    .limit(OTA_PAGE_SIZE);
  if (error) fail("overbooked bookings lookup", error);
  return (data ?? []).map((b) => ({ id: b.id, reference: b.reference, guestName: b.guest_name, checkIn: b.check_in, checkOut: b.check_out }));
}

/** For the mapping form: active rate plans with their room type's name. */
export async function ratePlanOptions(): Promise<{ id: string; label: string }[]> {
  await requirePermission("ota.view");
  const { data, error } = await (await db()).from("rate_plans").select("id, name, room_types(name)").eq("active", true).order("created_at", { ascending: false });
  if (error) fail("rate plan lookup", error);
  return (data as unknown as { id: string; name: string; room_types: { name: string } | null }[]).map((p) => ({ id: p.id, label: `${p.room_types?.name ?? "—"} · ${p.name}` }));
}

export async function connectionOptions(): Promise<{ id: string; name: string }[]> {
  return (await listConnections()).map((c) => ({ id: c.id, name: c.name }));
}

// ------------------------------------------------------------------ writes

const connectionSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(80, "Use at most 80 characters for the name."),
  provider: z.string().trim().regex(/^[a-z][a-z0-9_]{1,30}$/, "Provider must be lowercase letters, numbers or underscores, for example fake."),
  propertyId: z.string().trim().min(1, "Enter the property ID.").max(100, "Use at most 100 characters for the property ID."),
  secretName: z.string().trim().regex(/^OTA_[A-Z0-9_]{1,60}$/, "Secret name must look like OTA_EXAMPLE_SECRET."),
});

/** The secret value stays in a server environment variable; only its name is stored, and the name is never read back. */
export async function createConnection(input: { name: string; provider: string; propertyId: string; secretName: string }): Promise<string> {
  const user = await requirePermission("ota.manage");
  const parsed = connectionSchema.safeParse(input);
  if (!parsed.success) throw new UserFacingError(parsed.error.issues[0].message);
  const v = parsed.data;
  const { data, error } = await (await db())
    .from("ota_connections")
    .insert({ name: v.name, provider: v.provider, property_external_id: v.propertyId, secret_reference: v.secretName })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") throw new UserFacingError("This connection already exists.");
    fail("ota connection insert", error);
  }
  await logAdminAction({ actorId: user.id, action: "ota.connection_created", entityType: "ota_connection", entityId: data!.id, metadata: { provider: v.provider, name: v.name } });
  return "Connection added.";
}

export async function setConnectionStatus(id: string, status: string): Promise<string> {
  const user = await requirePermission("ota.manage");
  if (status !== "active" && status !== "paused") throw new UserFacingError("Choose active or paused.");
  const { data, error } = await (await db()).from("ota_connections").update({ status }).eq("id", id).select("id");
  if (error) fail("ota connection update", error);
  if (!data?.length) throw new UserFacingError("Connection not found.");
  await logAdminAction({ actorId: user.id, action: "ota.connection_updated", entityType: "ota_connection", entityId: id, metadata: { status } });
  if (status === "paused") return "Connection paused.";
  // Changes made while paused were never queued: send everything again.
  const { error: syncError } = await (await db()).rpc("ota_request_full_sync", { p_connection_id: id });
  if (syncError && syncError.code !== "42501") fail("ota full sync", syncError);
  return "Connection resumed.";
}

const mappingSchema = z.object({
  connectionId: z.guid("Choose a connection."),
  ratePlanId: z.guid("Choose a rate plan."),
  externalRoomId: z.string().trim().min(1, "Enter the external room ID.").max(100, "Use at most 100 characters for the room ID."),
  externalRateId: z.string().trim().min(1, "Enter the external rate ID.").max(100, "Use at most 100 characters for the rate ID."),
});

export async function createMapping(input: { connectionId: string; ratePlanId: string; externalRoomId: string; externalRateId: string }): Promise<string> {
  const user = await requirePermission("ota.manage");
  const parsed = mappingSchema.safeParse(input);
  if (!parsed.success) throw new UserFacingError(parsed.error.issues[0].message);
  const v = parsed.data;
  const client = await db();
  const { data: plan, error: planError } = await client.from("rate_plans").select("room_type_id").eq("id", v.ratePlanId).maybeSingle();
  if (planError) fail("rate plan lookup", planError);
  if (!plan) throw new UserFacingError("Choose a rate plan.");
  const { data, error } = await client
    .from("ota_mappings")
    .insert({ connection_id: v.connectionId, room_type_id: plan.room_type_id, rate_plan_id: v.ratePlanId, external_room_id: v.externalRoomId, external_rate_id: v.externalRateId })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") throw new UserFacingError("This mapping already exists.");
    if (error.code === "23503") throw new UserFacingError("Choose a connection.");
    fail("ota mapping insert", error);
  }
  await logAdminAction({
    actorId: user.id, action: "ota.mapping_created", entityType: "ota_mapping", entityId: data!.id,
    metadata: { connection_id: v.connectionId, rate_plan_id: v.ratePlanId },
  });
  return "Mapping added.";
}

export async function deleteMapping(id: string): Promise<string> {
  const user = await requirePermission("ota.manage");
  const { data, error } = await (await db()).from("ota_mappings").delete().eq("id", id).select("id, connection_id, rate_plan_id");
  if (error) fail("ota mapping delete", error);
  if (!data?.length) throw new UserFacingError("Mapping not found.");
  await logAdminAction({
    actorId: user.id, action: "ota.mapping_deleted", entityType: "ota_mapping", entityId: id,
    metadata: { connection_id: data[0].connection_id, rate_plan_id: data[0].rate_plan_id },
  });
  return "Mapping removed.";
}

/** Queues availability and rates for the connection's mappings (ota.sync, checked by the database), then sends one batch. */
export async function syncNow(connectionId: string): Promise<string> {
  const user = await requirePermission("ota.sync");
  const { data: queued, error } = await (await db()).rpc("ota_request_full_sync", { p_connection_id: connectionId });
  if (error) {
    if (error.code === "42501") throw new UserFacingError("You don't have permission to do that.");
    if (error.code === "22023") throw new UserFacingError(error.message);
    fail("ota full sync", error);
  }
  await logAdminAction({ actorId: user.id, action: "ota.sync_requested", entityType: "ota_connection", entityId: connectionId, metadata: { queued } });
  await runSyncBatch();
  return `Sync queued: ${plural(queued ?? 0, "update")}.`;
}

/** Retries a failed event (it is applied again right away) or a failed sync row (the worker sends it next). */
export async function retryItem(kind: string, id: string): Promise<string> {
  const user = await requirePermission("ota.sync");
  if (kind !== "event" && kind !== "sync") throw new UserFacingError("Unknown retry kind.");
  const { error } = await (await db()).rpc("ota_retry", { p_kind: kind, p_id: id });
  if (error) {
    if (error.code === "42501" || error.code === "22023") throw new UserFacingError(error.code === "42501" ? "You don't have permission to do that." : error.message);
    fail("ota retry", error);
  }
  await logAdminAction({ actorId: user.id, action: "ota.retried", entityType: kind === "event" ? "ota_event" : "ota_sync", entityId: id, metadata: { kind, id } });
  if (kind === "sync") return "Retry queued.";
  const applied = await applyOtaEvent(id);
  return `Event applied: ${applied.outcome}`;
}
