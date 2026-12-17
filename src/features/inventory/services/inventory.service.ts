import "server-only";
import { createClient } from "@/server/supabase/server";
import { expandDates } from "@/shared/lib/date-range";
import { bulkInventorySchema, type BulkInventoryInput } from "@/features/rooms/schemas/schemas";
import { requirePermission } from "@/features/auth/services/session";
import { logAdminAction } from "@/server/audit/audit.service";
import { monthRange } from "@/features/rates/services/rates.service";

export type InventoryDay = {
  date: string;
  totalRooms: number;
  isDefaultTotal: boolean;
  outOfOrder: number;
  manualAdjustment: number;
  booked: number;
  available: number;
};

/** One row per day, calculated by public.inventory_calendar (never a stored "available" number). */
export async function getInventoryMonth(roomTypeId: string, month: string): Promise<InventoryDay[]> {
  await requirePermission("inventory.view");
  const { from, to } = monthRange(month);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("inventory_calendar", { p_room_type_id: roomTypeId, p_from: from, p_to: to });
  if (error) throw error;
  return data.map((d) => ({
    date: d.stay_date, totalRooms: d.total_rooms, isDefaultTotal: d.is_default_total, outOfOrder: d.out_of_order,
    manualAdjustment: d.manual_adjustment, booked: d.booked, available: d.available,
  }));
}

/** Sets total rooms / out of order / adjustment on every chosen day. A day back at all defaults has its row removed. */
export async function applyBulkInventory(input: BulkInventoryInput): Promise<{ changedDays: number }> {
  const user = await requirePermission("inventory.manage");
  const v = bulkInventorySchema.parse(input);
  const dates = expandDates(v.from, v.to, v.weekdays);
  const supabase = await createClient();
  const { data: existing, error: readError } = await supabase
    .from("daily_inventory")
    .select("stay_date, total_rooms, out_of_order, manual_adjustment")
    .eq("room_type_id", v.roomTypeId)
    .gte("stay_date", v.from)
    .lte("stay_date", v.to);
  if (readError) throw readError;
  const byDate = new Map(existing.map((r) => [r.stay_date, r]));

  const upserts = [];
  const clears: string[] = [];
  for (const date of dates) {
    const cur = byDate.get(date);
    const total = v.totalRooms === undefined ? (cur?.total_rooms ?? null) : v.totalRooms === "default" ? null : v.totalRooms;
    const outOfOrder = v.outOfOrder ?? cur?.out_of_order ?? 0;
    const adjustment = v.manualAdjustment ?? cur?.manual_adjustment ?? 0;
    if (total === null && outOfOrder === 0 && adjustment === 0) {
      if (cur) clears.push(date);
    } else {
      upserts.push({ room_type_id: v.roomTypeId, stay_date: date, total_rooms: total, out_of_order: outOfOrder, manual_adjustment: adjustment, updated_by: user.id });
    }
  }
  if (upserts.length) {
    const { error } = await supabase.from("daily_inventory").upsert(upserts, { onConflict: "room_type_id,stay_date" });
    if (error) throw error;
  }
  if (clears.length) {
    const { error } = await supabase.from("daily_inventory").delete().eq("room_type_id", v.roomTypeId).in("stay_date", clears);
    if (error) throw error;
  }

  const fields = [
    v.totalRooms !== undefined && "totalRooms",
    v.outOfOrder !== undefined && "outOfOrder",
    v.manualAdjustment !== undefined && "manualAdjustment",
  ].filter((f): f is string => Boolean(f));
  await logAdminAction({
    actorId: user.id, action: "inventory.bulk_updated", entityType: "room_type", entityId: v.roomTypeId,
    metadata: { roomTypeId: v.roomTypeId, from: v.from, to: v.to, weekdays: v.weekdays, fields, changedDays: dates.length },
  });
  return { changedDays: dates.length };
}
