const dayFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" });
const monthFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long", year: "numeric" });

/** "2027-02-17" → "Wed 17 Feb 2027" (the accessible name of a calendar day). */
export function dayLabel(date: string): string {
  return dayFormat.format(new Date(`${date}T00:00:00Z`)).replaceAll(",", "");
}

/** "2027-02" → "February 2027". */
export function monthLabel(month: string): string {
  return monthFormat.format(new Date(`${month}-01T00:00:00Z`));
}

/** "2027-02" ± n months. */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

/** Mon = 0 … Sun = 6, for the blank cells before the 1st. */
export function leadingBlanks(firstDate: string): number {
  return (new Date(`${firstDate}T00:00:00Z`).getUTCDay() + 6) % 7;
}
