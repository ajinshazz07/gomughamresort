const joined = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

/** Sign-up date in India time, like "14 Dec 2026". */
export function formatJoined(iso: string): string {
  return joined.format(new Date(iso));
}
