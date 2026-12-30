const DAY = 86_400_000;
const MAX_DAYS = 366;
/** Longer periods than this are charted by month. */
const MAX_DAILY = 62;

export const PERIODS = [
  ["this-month", "This month"], ["last-month", "Last month"], ["next-month", "Next month"], ["last-30", "Last 30 days"], ["this-year", "This year"],
] as const;
export type Period = (typeof PERIODS)[number][0];
export type ReportRange = { period: Period | "custom"; from: string; to: string; error: string | null };

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => iso(Date.parse(day) + n * DAY);
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && iso(Date.parse(s)) === s;
export const daysIn = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1;

/** The nights a report covers, first and last included. Wrong dates give this month, with the reason. */
export function reportRange(q: { period?: string; from?: string; to?: string }, today: string): ReportRange {
  const [y, m] = today.split("-").map(Number);
  const month = (offset: number) => ({ from: iso(Date.UTC(y, m - 1 + offset, 1)), to: iso(Date.UTC(y, m + offset, 0)) });
  const thisMonth = { period: "this-month" as const, ...month(0) };

  if (q.from || q.to) {
    const { from = "", to = "" } = q;
    if (!isDay(from) || !isDay(to)) return { ...thisMonth, error: "Choose both a start and an end date." };
    if (to < from) return { ...thisMonth, error: "The end date is before the start date." };
    if (daysIn(from, to) > MAX_DAYS) return { ...thisMonth, error: "Choose a year or less." };
    return { period: "custom", from, to, error: null };
  }
  switch (q.period) {
    case "last-month": return { period: q.period, ...month(-1), error: null };
    case "next-month": return { period: q.period, ...month(1), error: null };
    case "last-30": return { period: q.period, from: addDays(today, -29), to: today, error: null };
    case "this-year": return { period: q.period, from: `${y}-01-01`, to: `${y}-12-31`, error: null };
    default: return { ...thisMonth, error: null };
  }
}

/** One booked night; prices are per room, as stored. */
export type StayNight = { bookingId: string; stayDate: string; roomTypeId: string; rooms: number; priceMinor: number; taxMinor: number };
export type RoomTypeRooms = { id: string; name: string; rooms: number };
export type StayFigures = { stays: number; nightsSold: number; nightsAvailable: number; occupancyPct: number; revenueMinor: number; taxMinor: number; averageRateMinor: number };
export type Bucket = { label: string; revenueMinor: number; nightsSold: number };
export type StayReport = { total: StayFigures; byRoomType: (StayFigures & { name: string })[]; buckets: Bucket[] };

function figures(nights: StayNight[], nightsAvailable: number): StayFigures {
  const nightsSold = nights.reduce((n, x) => n + x.rooms, 0);
  const revenueMinor = nights.reduce((n, x) => n + x.rooms * x.priceMinor, 0);
  return {
    stays: new Set(nights.map((x) => x.bookingId)).size,
    nightsSold,
    nightsAvailable,
    occupancyPct: nightsAvailable ? Math.round((nightsSold / nightsAvailable) * 1000) / 10 : 0,
    revenueMinor,
    taxMinor: nights.reduce((n, x) => n + x.rooms * x.taxMinor, 0),
    averageRateMinor: nightsSold ? Math.round(revenueMinor / nightsSold) : 0,
  };
}

/** Revenue and occupancy by the night stayed, so a stay across two months is split between them. */
export function buildStayReport(from: string, to: string, types: RoomTypeRooms[], nights: StayNight[]): StayReport {
  const days = daysIn(from, to);
  const known = new Set(types.map((t) => t.id));
  const other = nights.filter((n) => !known.has(n.roomTypeId));

  const monthly = days > MAX_DAILY;
  const label = (day: string) => new Date(day).toLocaleDateString("en-GB", { timeZone: "UTC", ...(monthly ? { month: "short", year: "numeric" } : { day: "numeric", month: "short" }) });
  const key = (day: string) => (monthly ? day.slice(0, 7) : day);
  const buckets = new Map<string, Bucket>();
  for (let i = 0; i < days; i++) {
    const day = addDays(from, i);
    if (!buckets.has(key(day))) buckets.set(key(day), { label: label(day), revenueMinor: 0, nightsSold: 0 });
  }
  for (const n of nights) {
    const b = buckets.get(key(n.stayDate));
    if (!b) continue;
    b.revenueMinor += n.rooms * n.priceMinor;
    b.nightsSold += n.rooms;
  }

  return {
    total: figures(nights, types.reduce((n, t) => n + t.rooms, 0) * days),
    byRoomType: [
      ...types.map((t) => ({ name: t.name, ...figures(nights.filter((n) => n.roomTypeId === t.id), t.rooms * days) })),
      ...(other.length ? [{ name: "Other", ...figures(other, 0) }] : []),
    ],
    buckets: [...buckets.values()],
  };
}
