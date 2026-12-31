import type { DateRange } from "@/features/website/lib/date-range-pick";
import type { Search } from "@/features/website/lib/search-params";
import type { Guests } from "@/features/website/lib/search.store";

/** The stay picked earlier in this visit, when it is complete and not in the past. */
export function rememberedStay(range: DateRange, guests: Guests, minDate: string): Search | null {
  if (!range.checkIn || !range.checkOut || range.checkIn < minDate) return null;
  return { ...range, ...guests };
}

/** The lower band of the card, under the dates: the total, or why there is none. */
export const CARD_BAND = "rounded-b-[12px] bg-linear-to-r from-[#cfe3f7] to-[#fbe5d2] px-5 py-4";

/** The dark button below the card. The `!` is needed: the site theme makes every button a thin-lettered pill. */
export const CARD_BUTTON = "mt-4 h-14 w-full rounded-[10px]! bg-[#1c1c28] text-lg! font-semibold! tracking-normal! text-white normal-case! hover:bg-[#2d2d3d]";

const short = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** "2026-12-29" → "Tue, 29 Dec". */
export function cardDate(iso: string): string {
  const part = Object.fromEntries(short.formatToParts(new Date(`${iso}T00:00:00Z`)).map((p) => [p.type, p.value]));
  return `${part.weekday}, ${part.day} ${part.month}`;
}

export const guestsText = (adults: number, children: number) => `${adults} ${adults === 1 ? "Adult" : "Adults"}, ${children} ${children < 2 ? "Child" : "Children"}`;

export const roomsText = (rooms: number) => `${rooms} ${rooms === 1 ? "Room" : "Rooms"}`;
