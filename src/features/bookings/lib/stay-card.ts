import type { DateRange } from "@/features/website/lib/date-range-pick";
import type { Search } from "@/features/website/lib/search-params";
import type { Guests } from "@/features/website/lib/search.store";

/** The stay picked earlier in this visit, when it is complete and not in the past. */
export function rememberedStay(range: DateRange, guests: Guests, minDate: string): Search | null {
  if (!range.checkIn || !range.checkOut || range.checkIn < minDate) return null;
  return { ...range, ...guests };
}

export const guestsText = (adults: number, children: number) => `${adults} ${adults === 1 ? "Adult" : "Adults"}, ${children} ${children === 1 ? "Child" : "Children"}`;

export const roomsText = (rooms: number) => `${rooms} ${rooms === 1 ? "Room" : "Rooms"}`;
