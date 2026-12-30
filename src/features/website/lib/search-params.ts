export type Search = { checkIn: string; checkOut: string; adults: number; children: number; rooms: number };

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The search carried in the address (the search bar sends it there), or null when the dates are missing or incomplete.
 * `get` reads one query parameter, so it works with `URLSearchParams` and `ReadonlyURLSearchParams` alike.
 */
export function searchFromParams(get: (name: string) => string | null): Search | null {
  const checkIn = get("checkIn") ?? "";
  const checkOut = get("checkOut") ?? "";
  if (!ISO_DAY.test(checkIn) || !ISO_DAY.test(checkOut)) return null;
  const num = (name: string, fallback: number) => {
    const raw = get(name);
    if (raw === null || raw === "") return fallback;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 0 ? n : fallback;
  };
  return { checkIn, checkOut, adults: Math.max(1, num("adults", 2)), children: num("children", 0), rooms: Math.max(1, num("rooms", 1)) };
}

/** `path` carrying the search, so the next page starts with the same dates and guests. */
export function withSearch(path: string, search: Search | null): string {
  if (!search) return path;
  const q = new URLSearchParams({
    checkIn: search.checkIn, checkOut: search.checkOut,
    adults: String(search.adults), children: String(search.children), rooms: String(search.rooms),
  });
  const [address, section] = path.split("#");
  return `${address}?${q}${section === undefined ? "" : `#${section}`}`;
}
