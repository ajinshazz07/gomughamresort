import "server-only";
import { createClient } from "@/server/supabase/server";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { requirePermission } from "@/features/auth/services/session";
import { listRooms } from "@/features/rooms/services/rooms.service";

export const RANGES = [7, 30, 90] as const;
export type Range = (typeof RANGES)[number];

export type Trend = { value: number; previous: number; spark: number[] };
export type RecentBooking = { reference: string; guest: string; roomType: string; createdAt: string; status: string; totalMinor: number };

export type DashboardData = {
  today: string;
  range: Range;
  bookings: null | {
    total: number;
    trend: Trend;
    revenue: null | { totalMinor: number; trend: Trend };
    series: { label: string; count: number }[];
    recent: RecentBooking[];
    topRoomTypes: { name: string; count: number }[];
  };
  rooms: null | {
    total: number;
    outOfOrder: number;
    occupiedToday: number;
    availableToday: number;
    byType: { name: string; count: number }[];
  };
  guests: null | { total: number; trend: Trend };
};

/** Bookings that count as real business: confirmed or later. Holds, expired, failed and unpaid ones do not. */
const COUNTED = ["confirmed", "checked_in", "checked_out"];
const SHOWN_RECENT = ["pending_payment", "confirmed", "checked_in", "checked_out", "cancelled"];
const DAY = 86_400_000;

const dayKey = (d: Date) => d.toISOString().slice(0, 10);
const istToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

function trendOf(dates: string[], today: string, weight: (i: number) => number = () => 1): Trend {
  const t0 = Date.parse(today);
  const inWindow = (from: number, to: number) => dates.reduce((n, d, i) => {
    const age = Math.floor((t0 - Date.parse(d.slice(0, 10))) / DAY);
    return age >= from && age < to ? n + weight(i) : n;
  }, 0);
  const spark = Array.from({ length: 30 }, (_, k) => inWindow(29 - k, 30 - k));
  return { value: inWindow(0, 30), previous: inWindow(30, 60), spark };
}

export async function getDashboardData(permissions: readonly string[], rangeParam: number): Promise<DashboardData> {
  await requirePermission("dashboard.view");
  const range = (RANGES as readonly number[]).includes(rangeParam) ? (rangeParam as Range) : 30;
  const today = istToday();
  const supabase = await createClient();
  const data: DashboardData = { today, range, bookings: null, rooms: null, guests: null };

  const canBookings = hasPermission(permissions, "bookings.view");
  const canRooms = hasPermission(permissions, "rooms.view");

  const [bookingRows, rooms, guestCount] = await Promise.all([
    canBookings
      ? supabase
          .from("bookings")
          .select("reference, status, created_at, check_in, check_out, total_minor, room_type_name, rooms_count, guest_name")
          .order("created_at", { ascending: false })
          .limit(5000)
          .then((r) => r.data ?? [])
      : Promise.resolve(null),
    canRooms ? listRooms() : Promise.resolve(null),
    hasPermission(permissions, "guests.view")
      ? supabase.from("profiles").select("created_at").eq("role", "customer").order("created_at", { ascending: false }).limit(5000).then((r) => r.data ?? [])
      : Promise.resolve(null),
  ]);

  if (bookingRows) {
    const counted = bookingRows.filter((b) => COUNTED.includes(b.status));
    const trend = trendOf(counted.map((b) => b.created_at), today);
    const t0 = Date.parse(today);
    const series = Array.from({ length: range }, (_, k) => {
      const d = new Date(t0 - (range - 1 - k) * DAY);
      return { key: dayKey(d), label: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }), count: 0 };
    });
    for (const b of counted) {
      const s = series.find((x) => x.key === b.created_at.slice(0, 10));
      if (s) s.count += 1;
    }
    const roomTotals = new Map<string, number>();
    for (const b of counted) {
      if ((t0 - Date.parse(b.created_at.slice(0, 10))) / DAY < 90) roomTotals.set(b.room_type_name, (roomTotals.get(b.room_type_name) ?? 0) + 1);
    }
    data.bookings = {
      total: counted.length,
      trend,
      revenue: hasPermission(permissions, "payments.view")
        ? { totalMinor: counted.reduce((n, b) => n + b.total_minor, 0), trend: trendOf(counted.map((b) => b.created_at), today, (i) => counted[i].total_minor) }
        : null,
      series: series.map((s) => ({ label: s.label, count: s.count })),
      recent: bookingRows
        .filter((b) => SHOWN_RECENT.includes(b.status))
        .slice(0, 6)
        .map((b) => ({ reference: b.reference, guest: b.guest_name ?? "Guest", roomType: b.room_type_name, createdAt: b.created_at, status: b.status, totalMinor: b.total_minor })),
      topRoomTypes: [...roomTotals].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 4),
    };

    if (rooms) {
      const active = rooms.filter((r) => r.status !== "retired");
      const outOfOrder = active.filter((r) => r.status === "out_of_order").length;
      const sleepingToday = bookingRows
        .filter((b) => (b.status === "confirmed" || b.status === "checked_in") && b.check_in <= today && today < b.check_out)
        .reduce((n, b) => n + b.rooms_count, 0);
      const occupied = Math.min(sleepingToday, Math.max(active.length - outOfOrder, 0));
      data.rooms = { total: active.length, outOfOrder, occupiedToday: occupied, availableToday: Math.max(active.length - outOfOrder - occupied, 0), byType: byType(active) };
    }
  } else if (rooms) {
    const active = rooms.filter((r) => r.status !== "retired");
    const outOfOrder = active.filter((r) => r.status === "out_of_order").length;
    data.rooms = { total: active.length, outOfOrder, occupiedToday: 0, availableToday: Math.max(active.length - outOfOrder, 0), byType: byType(active) };
  }

  if (guestCount) data.guests = { total: guestCount.length, trend: trendOf(guestCount.map((g) => g.created_at), today) };
  return data;
}

function byType(rooms: { roomTypeName: string }[]) {
  const m = new Map<string, number>();
  for (const r of rooms) m.set(r.roomTypeName, (m.get(r.roomTypeName) ?? 0) + 1);
  return [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}
