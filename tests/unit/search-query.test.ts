import { describe, expect, it } from "vitest";
import { searchFromParams, withSearch } from "@/features/website/lib/search-params";

const search = { checkIn: "2027-02-10", checkOut: "2027-02-12", adults: 2, children: 1, rooms: 1 };

describe("withSearch", () => {
  it("adds the search to an address, readable again by searchFromParams", () => {
    const url = withSearch("/rooms/garden-cottage", search);
    expect(url).toBe("/rooms/garden-cottage?checkIn=2027-02-10&checkOut=2027-02-12&adults=2&children=1&rooms=1");
    const q = new URLSearchParams(url.split("?")[1]);
    expect(searchFromParams((n) => q.get(n))).toEqual(search);
  });
  it("puts the search before a #section, not after it", () => {
    expect(withSearch("/#accommodation", search)).toBe("/?checkIn=2027-02-10&checkOut=2027-02-12&adults=2&children=1&rooms=1#accommodation");
  });
  it("leaves the address alone without a search", () => {
    expect(withSearch("/book/room/garden-cottage", null)).toBe("/book/room/garden-cottage");
  });
});
