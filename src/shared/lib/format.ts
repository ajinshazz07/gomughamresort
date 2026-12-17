const day = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" });
const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** "2026-12-21" → "Mon 21 Dec 2026" (a stay date has no time zone). */
export function stayDateLabel(iso: string): string {
  return day.format(new Date(`${iso}T00:00:00Z`)).replaceAll(",", "");
}

/** A timestamp as resort clock time, "14:35". */
export function resortTimeLabel(timestamp: string): string {
  return time.format(new Date(timestamp));
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function partyLine(b: { adults: number; children: number; rooms: number }): string {
  return `${plural(b.adults, "adult")}, ${plural(b.children, "child", "children")}, ${plural(b.rooms, "room")}`;
}

const dateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** A timestamp in resort time, "14 Dec 2026, 14:35". */
export function resortDateTimeLabel(timestamp: string): string {
  return dateTime.format(new Date(timestamp));
}
