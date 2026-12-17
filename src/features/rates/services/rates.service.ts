import "server-only";
import { createClient } from "@/server/supabase/server";
import { UserFacingError } from "@/shared/lib/action-error";
import { addDays, daysBetween, expandDates, parseIsoDate } from "@/shared/lib/date-range";
import type { MealPlan } from "@/features/rooms/lib/meal-plans";
import { bulkRatePriceMinor, bulkRateSchema, ratePlanSchema, type BulkRateInput, type RatePlanInput } from "@/features/rooms/schemas/schemas";
import { requirePermission } from "@/features/auth/services/session";
import { logAdminAction } from "@/server/audit/audit.service";

export type AdminRatePlan = {
  id: string;
  roomTypeId: string;
  roomTypeName: string;
  name: string;
  mealPlan: MealPlan;
  cancellationPolicy: string;
  sortOrder: number;
  active: boolean;
};

export type RateDay = {
  date: string;
  priceMinor: number | null;
  minStay: number;
  closedToArrival: boolean;
  stopSell: boolean;
};

export async function listRatePlans(roomTypeId?: string): Promise<AdminRatePlan[]> {
  await requirePermission("rates.view");
  const supabase = await createClient();
  let query = supabase
    .from("rate_plans")
    .select("id, room_type_id, name, meal_plan, cancellation_policy, sort_order, active, room_types(name, sort_order)");
  if (roomTypeId) query = query.eq("room_type_id", roomTypeId);
  const { data, error } = await query;
  if (error) throw error;
  return data
    .map((p) => ({
      id: p.id, roomTypeId: p.room_type_id, roomTypeName: p.room_types?.name ?? "", name: p.name, mealPlan: p.meal_plan,
      cancellationPolicy: p.cancellation_policy, sortOrder: p.sort_order, active: p.active,
      typeSort: p.room_types?.sort_order ?? 0,
    }))
    .sort((a, b) => a.typeSort - b.typeSort || a.roomTypeName.localeCompare(b.roomTypeName) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .map((p) => ({
      id: p.id, roomTypeId: p.roomTypeId, roomTypeName: p.roomTypeName, name: p.name, mealPlan: p.mealPlan,
      cancellationPolicy: p.cancellationPolicy, sortOrder: p.sortOrder, active: p.active,
    }));
}

function planColumns(v: RatePlanInput) {
  return { room_type_id: v.roomTypeId, name: v.name, meal_plan: v.mealPlan, cancellation_policy: v.cancellationPolicy, sort_order: v.sortOrder, active: v.active };
}

export async function createRatePlan(input: RatePlanInput): Promise<{ id: string }> {
  const user = await requirePermission("rates.manage");
  const v = ratePlanSchema.parse(input);
  const supabase = await createClient();
  const { data, error } = await supabase.from("rate_plans").insert(planColumns(v)).select("id").single();
  if (error || !data) throw error ?? new Error("rate plan insert failed");
  await logAdminAction({ actorId: user.id, action: "rate_plan.created", entityType: "rate_plan", entityId: data.id, metadata: { name: v.name } });
  return { id: data.id };
}

export async function updateRatePlan(id: string, input: RatePlanInput): Promise<void> {
  const user = await requirePermission("rates.manage");
  const v = ratePlanSchema.parse(input);
  const supabase = await createClient();
  const { data: before, error: readError } = await supabase.from("rate_plans").select("*").eq("id", id).maybeSingle();
  if (readError) throw readError;
  if (!before) throw new UserFacingError("That rate plan no longer exists.");
  // A plan's prices belong to its room type, so the room type never changes after creation.
  const cols = planColumns(v);
  const next = { name: cols.name, meal_plan: cols.meal_plan, cancellation_policy: cols.cancellation_policy, sort_order: cols.sort_order, active: cols.active };
  const { error } = await supabase.from("rate_plans").update(next).eq("id", id);
  if (error) throw error;
  const fields = (Object.keys(next) as (keyof typeof next)[]).filter((k) => before[k] !== next[k]);
  if (fields.length) {
    await logAdminAction({ actorId: user.id, action: "rate_plan.updated", entityType: "rate_plan", entityId: id, metadata: { fields } });
  }
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** First and last day of a "YYYY-MM" month. */
export function monthRange(month: string): { from: string; to: string } {
  if (!MONTH.test(month)) throw new UserFacingError("Choose a month like 2027-01.");
  const from = `${month}-01`;
  const [y, m] = month.split("-").map(Number);
  const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { from, to };
}

export async function getRateMonth(ratePlanId: string, month: string): Promise<RateDay[]> {
  await requirePermission("rates.view");
  const { from, to } = monthRange(month);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("daily_rates")
    .select("stay_date, price_minor, min_stay, closed_to_arrival, stop_sell")
    .eq("rate_plan_id", ratePlanId)
    .gte("stay_date", from)
    .lte("stay_date", to);
  if (error) throw error;
  const byDate = new Map(data.map((r) => [r.stay_date, r]));
  return Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => {
    const date = addDays(from, i);
    const r = byDate.get(date);
    return {
      date,
      priceMinor: r?.price_minor ?? null,
      minStay: r?.min_stay ?? 1,
      closedToArrival: r?.closed_to_arrival ?? false,
      stopSell: r?.stop_sell ?? false,
    };
  });
}

const tri = (v: "unchanged" | "yes" | "no", current: boolean) => (v === "unchanged" ? current : v === "yes");

/** Sets the given fields on every chosen day. Days with no price yet are skipped unless a price is given. */
export async function applyBulkRates(input: BulkRateInput): Promise<{ changedDays: number }> {
  const user = await requirePermission("rates.manage");
  const v = bulkRateSchema.parse(input);
  const priceMinor = bulkRatePriceMinor(v);
  const dates = expandDates(v.from, v.to, v.weekdays);
  const supabase = await createClient();
  const { data: existing, error: readError } = await supabase
    .from("daily_rates")
    .select("stay_date, price_minor, tax_rule, min_stay, closed_to_arrival, stop_sell")
    .eq("rate_plan_id", v.ratePlanId)
    .gte("stay_date", v.from)
    .lte("stay_date", v.to);
  if (readError) throw readError;
  const byDate = new Map(existing.map((r) => [r.stay_date, r]));

  const rows = dates.flatMap((date) => {
    const cur = byDate.get(date);
    const price = priceMinor ?? cur?.price_minor;
    if (price === undefined) return [];
    return [{
      rate_plan_id: v.ratePlanId,
      stay_date: date,
      price_minor: price,
      tax_rule: cur?.tax_rule ?? "gst_hotel",
      min_stay: v.minStay ?? cur?.min_stay ?? 1,
      closed_to_arrival: tri(v.closedToArrival, cur?.closed_to_arrival ?? false),
      stop_sell: tri(v.stopSell, cur?.stop_sell ?? false),
      updated_by: user.id,
    }];
  });
  if (!rows.length) {
    throw new UserFacingError(dates.length ? "None of those days has a price yet. Enter a price to open them for sale." : "None of the chosen weekdays fall in those dates.");
  }

  const { error } = await supabase.from("daily_rates").upsert(rows, { onConflict: "rate_plan_id,stay_date" });
  if (error) throw error;

  const fields = [
    priceMinor !== undefined && "price",
    v.minStay !== undefined && "minStay",
    v.closedToArrival !== "unchanged" && "closedToArrival",
    v.stopSell !== "unchanged" && "stopSell",
  ].filter((f): f is string => Boolean(f));
  await logAdminAction({
    actorId: user.id, action: "rates.bulk_updated", entityType: "rate_plan", entityId: v.ratePlanId,
    metadata: { ratePlanId: v.ratePlanId, from: v.from, to: v.to, weekdays: v.weekdays, fields, changedDays: rows.length },
  });
  return { changedDays: rows.length };
}

/** Removes the prices for the chosen days: those days can no longer be sold. */
export async function clearRates(ratePlanId: string, from: string, to: string, weekdays: number[]): Promise<{ clearedDays: number }> {
  const user = await requirePermission("rates.manage");
  if (parseIsoDate(from) === null || parseIsoDate(to) === null) throw new UserFacingError("Enter a date like 2027-01-31.");
  if (daysBetween(from, to) < 0) throw new UserFacingError("The end date must be on or after the start date.");
  if (daysBetween(from, to) > 365) throw new UserFacingError("Choose at most 366 days at a time.");
  const dates = expandDates(from, to, weekdays);
  if (!dates.length) throw new UserFacingError("None of the chosen weekdays fall in those dates.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("daily_rates").delete().eq("rate_plan_id", ratePlanId).in("stay_date", dates).select("id");
  if (error) throw error;
  await logAdminAction({
    actorId: user.id, action: "rates.cleared", entityType: "rate_plan", entityId: ratePlanId,
    metadata: { ratePlanId, from, to, weekdays, clearedDays: data.length },
  });
  return { clearedDays: data.length };
}
