export type DateRange = { checkIn: string; checkOut: string };

/** Click logic for a two-click range: first click sets check-in, a later day sets check-out, anything else restarts. */
export function pickDate(range: DateRange, day: string): DateRange {
  if (range.checkIn && !range.checkOut && day > range.checkIn) return { checkIn: range.checkIn, checkOut: day };
  return { checkIn: day, checkOut: "" };
}

/** "2 Guests, 1 Room". Children count as guests. */
export function guestsLabel(adults: number, children: number, rooms: number): string {
  const guests = adults + children;
  return `${guests} ${guests === 1 ? "Guest" : "Guests"}, ${rooms} ${rooms === 1 ? "Room" : "Rooms"}`;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** ISO days of a month (month is 0-based), Monday first, padded with null before the 1st. Pure date maths, no timezone. */
export function monthGrid(year: number, month: number): (string | null)[] {
  const first = new Date(Date.UTC(year, month, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: days }, (_, i) => `${year}-${pad(month + 1)}-${pad(i + 1)}`),
  ];
}
