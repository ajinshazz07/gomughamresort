import { create } from "zustand";
import type { DateRange } from "./date-range-pick";
import type { Search } from "./search-params";

export type Guests = { adults: number; children: number; rooms: number };

export const DEFAULT_GUESTS: Guests = { adults: 2, children: 0, rooms: 1 };
const EMPTY_RANGE: DateRange = { checkIn: "", checkOut: "" };

type SearchState = {
  range: DateRange;
  guests: Guests;
  setRange: (range: DateRange) => void;
  setGuests: (guests: Guests) => void;
  /** Fill the bars from a search that came in through the address. */
  seed: (search: Search) => void;
  reset: () => void;
};

/**
 * The dates and guests the visitor is choosing, shared by every search bar on the page (hero, bottom bar, phone dock).
 * Client-only and never persisted: it starts empty on the server and in the browser alike, so there is nothing to
 * mismatch on hydration; the address is the shareable record of a finished search.
 */
export const useSearchStore = create<SearchState>()((set) => ({
  range: EMPTY_RANGE,
  guests: DEFAULT_GUESTS,
  setRange: (range) => set({ range }),
  setGuests: (guests) => set({ guests }),
  seed: (s) =>
    set({
      range: { checkIn: s.checkIn, checkOut: s.checkOut },
      guests: { adults: s.adults, children: s.children, rooms: s.rooms },
    }),
  reset: () => set({ range: EMPTY_RANGE, guests: DEFAULT_GUESTS }),
}));
