// Dates are plain "YYYY-MM-DD" strings (stay dates have no time). Arithmetic is done in UTC so the
// server's time zone never shifts a day. "Today" is the resort's date in Asia/Kolkata.

export const RESORT_TIME_ZONE = "Asia/Kolkata";

export const WEEKDAYS = [
  { value: 1, label: "Mon" }, { value: 2, label: "Tue" }, { value: 3, label: "Wed" }, { value: 4, label: "Thu" },
  { value: 5, label: "Fri" }, { value: 6, label: "Sat" }, { value: 7, label: "Sun" },
] as const;

const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parses "YYYY-MM-DD" to a UTC timestamp, or null when it is not a real date. */
export function parseIsoDate(s: string): number | null {
  const m = ISO_DATE.exec(s);
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return toIsoDate(t) === s ? t : null;
}

export function toIsoDate(t: number): string {
  return new Date(t).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const t = parseIsoDate(date);
  if (t === null) throw new RangeError(`Not a date: ${date}`);
  return toIsoDate(t + days * DAY_MS);
}

/** Days from a to b (b − a). */
export function daysBetween(a: string, b: string): number {
  const ta = parseIsoDate(a);
  const tb = parseIsoDate(b);
  if (ta === null || tb === null) throw new RangeError("Not a date");
  return Math.round((tb - ta) / DAY_MS);
}

/** ISO weekday: Monday = 1 … Sunday = 7. */
export function isoWeekday(date: string): number {
  const t = parseIsoDate(date);
  if (t === null) throw new RangeError(`Not a date: ${date}`);
  return new Date(t).getUTCDay() || 7;
}

/** Every date from `from` to `to` (inclusive) whose ISO weekday is in `weekdays`. At most 366 days. */
export function expandDates(from: string, to: string, weekdays: readonly number[]): string[] {
  const start = parseIsoDate(from);
  const end = parseIsoDate(to);
  if (start === null || end === null) throw new RangeError("Not a date");
  const span = (end - start) / DAY_MS;
  if (span < 0) throw new RangeError("The end date is before the start date");
  if (span > 365) throw new RangeError("At most 366 days");
  const wanted = new Set(weekdays);
  const out: string[] = [];
  for (let t = start; t <= end; t += DAY_MS) {
    if (wanted.has(new Date(t).getUTCDay() || 7)) out.push(toIsoDate(t));
  }
  return out;
}

const resortDate = new Intl.DateTimeFormat("en-CA", { timeZone: RESORT_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

/** The resort's date today, as "YYYY-MM-DD". */
export function todayInResort(now: Date = new Date()): string {
  return resortDate.format(now);
}
