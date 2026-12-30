import "server-only";
import { requirePermission } from "@/features/auth/services/session";
import { createClient } from "@/server/supabase/server";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { addDays, buildStayReport, type StayReport } from "../lib/report";

/** Stays that count as real business. Holds, unpaid, expired, failed and cancelled bookings do not. */
const COUNTED = ["confirmed", "checked_in", "checked_out"] as const;
const PAGE = 1000;

export type Report = {
  stays: StayReport;
  /** Bookings made in the period, whenever the stay is. */
  made: { confirmed: number; cancelled: number };
  /** Online payments only; null without payments.view. */
  money: null | { receivedMinor: number; refundedMinor: number };
};

/** Supabase returns at most 1,000 rows a request, so read on until a page comes back short. */
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1);
    if (error) throw error; // a report with rows missing would look right and be wrong
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return rows;
  }
}

export async function getReport(from: string, to: string): Promise<Report> {
  const user = await requirePermission("reports.view");
  // Row level security hides bookings and rooms without these, which would read as an empty resort.
  await requirePermission("bookings.view");
  await requirePermission("rooms.view");
  const supabase = await createClient();
  // Days are resort days (India).
  const start = `${from}T00:00:00+05:30`;
  const end = `${addDays(to, 1)}T00:00:00+05:30`;

  const [nights, types, rooms, made, payments, refunds] = await Promise.all([
    all((a, b) =>
      supabase.from("booking_nights")
        .select("booking_id, stay_date, room_type_id, rooms, price_minor, tax_minor, bookings!inner(status)")
        .in("bookings.status", [...COUNTED]).gte("stay_date", from).lte("stay_date", to)
        .order("stay_date").order("booking_id").range(a, b)),
    all((a, b) => supabase.from("room_types").select("id, name, active").order("sort_order").order("id").range(a, b)),
    all((a, b) => supabase.from("rooms").select("room_type_id").neq("status", "retired").order("id").range(a, b)),
    all((a, b) =>
      supabase.from("bookings").select("status").not("confirmed_at", "is", null)
        .gte("created_at", start).lt("created_at", end).order("id").range(a, b)),
    hasPermission(user.permissions, "payments.view")
      ? all((a, b) => supabase.from("payments").select("amount_minor").eq("status", "paid").gte("verified_at", start).lt("verified_at", end).order("id").range(a, b))
      : null,
    hasPermission(user.permissions, "payments.view")
      ? all((a, b) => supabase.from("refunds").select("amount_minor").eq("status", "processed").gte("processed_at", start).lt("processed_at", end).order("id").range(a, b))
      : null,
  ]);

  const roomCount = new Map<string, number>();
  for (const r of rooms) roomCount.set(r.room_type_id, (roomCount.get(r.room_type_id) ?? 0) + 1);
  const stayed = new Set(nights.map((n) => n.room_type_id));
  const sum = (rows: { amount_minor: number }[]) => rows.reduce((n, r) => n + r.amount_minor, 0);

  return {
    stays: buildStayReport(
      from,
      to,
      types.filter((t) => t.active || stayed.has(t.id)).map((t) => ({ id: t.id, name: t.name, rooms: roomCount.get(t.id) ?? 0 })),
      nights.map((n) => ({ bookingId: n.booking_id, stayDate: n.stay_date, roomTypeId: n.room_type_id, rooms: n.rooms, priceMinor: n.price_minor, taxMinor: n.tax_minor })),
    ),
    made: { confirmed: made.filter((b) => b.status !== "cancelled").length, cancelled: made.filter((b) => b.status === "cancelled").length },
    money: payments && refunds ? { receivedMinor: sum(payments), refundedMinor: sum(refunds) } : null,
  };
}
