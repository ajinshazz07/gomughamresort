import { serviceClient } from "./supabase-admin";

const IST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });

/** The resort's date `offset` days from today, as YYYY-MM-DD. */
export function resortDate(offset = 0): string {
  const [y, m, d] = IST.format(new Date()).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
}

/** A short unique token (room numbers are at most 10 characters). */
export function shortId(): string {
  return Math.random().toString(36).slice(2, 7);
}

type TestRoomTypeInput = {
  name: string;
  rooms: number;
  maxAdults: number;
  maxChildren: number;
  maxOccupancy: number;
  active: boolean;
  /** Price per night for the seeded rates, in paise. */
  priceMinor: number;
  /** Rates are set for resortDate(rateFrom) .. resortDate(rateFrom + rateDays - 1). */
  rateFrom: number;
  rateDays: number;
  imageIds: string[];
};

/** Service-role setup: an active room type with physical rooms, one active rate plan and prices. */
export async function createTestRoomType(input: Partial<TestRoomTypeInput> = {}) {
  const v: TestRoomTypeInput = {
    name: `Test room ${shortId()}`, rooms: 2, maxAdults: 2, maxChildren: 1, maxOccupancy: 3, active: true,
    priceMinor: 600000, rateFrom: 0, rateDays: 30, imageIds: [], ...input,
  };
  const db = serviceClient();
  const slug = `e2e-room-${Date.now()}-${shortId()}`;
  const { data: rt, error } = await db
    .from("room_types")
    .insert({ name: v.name, slug, max_adults: v.maxAdults, max_children: v.maxChildren, max_occupancy: v.maxOccupancy, active: v.active, sort_order: 900 })
    .select("id")
    .single();
  if (error || !rt) throw error ?? new Error("room type insert failed");
  if (v.imageIds.length) {
    const { error: imgError } = await db.from("room_type_images").insert(v.imageIds.map((media_id, sort_order) => ({ room_type_id: rt.id, media_id, sort_order })));
    if (imgError) throw imgError;
  }
  const prefix = shortId().slice(0, 4).toUpperCase();
  const roomNumbers = Array.from({ length: v.rooms }, (_, i) => `${prefix}${i + 1}`);
  if (v.rooms) {
    const { error: roomError } = await db.from("rooms").insert(roomNumbers.map((room_number) => ({ room_type_id: rt.id, room_number })));
    if (roomError) throw roomError;
  }
  const { data: plan, error: planError } = await db
    .from("rate_plans")
    .insert({ room_type_id: rt.id, name: "Room only", meal_plan: "room_only", cancellation_policy: "Free cancellation up to 7 days before arrival." })
    .select("id")
    .single();
  if (planError || !plan) throw planError ?? new Error("rate plan insert failed");
  if (v.rateDays) await setTestRates(plan.id, resortDate(v.rateFrom), resortDate(v.rateFrom + v.rateDays - 1), v.priceMinor);
  return { id: rt.id, slug, name: v.name, ratePlanId: plan.id, roomNumbers };
}

/** Upserts one price (and optional flags) for every date from..to. */
export async function setTestRates(
  ratePlanId: string, from: string, to: string, priceMinor: number,
  extra: { min_stay?: number; closed_to_arrival?: boolean; stop_sell?: boolean } = {},
) {
  const rows = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000) {
    rows.push({ rate_plan_id: ratePlanId, stay_date: new Date(t).toISOString().slice(0, 10), price_minor: priceMinor, ...extra });
  }
  const { error } = await serviceClient().from("daily_rates").upsert(rows, { onConflict: "rate_plan_id,stay_date" });
  if (error) throw error;
}

export async function auditRows(action: string, actorId: string) {
  const { data, error } = await serviceClient().from("admin_audit_logs").select("entity_id, metadata").eq("action", action).eq("actor_id", actorId);
  if (error) throw error;
  return data;
}
