import { beforeEach, describe, expect, it } from "vitest";
import { searchFromParams } from "@/features/website/lib/search-params";
import { DEFAULT_GUESTS, useSearchStore } from "@/features/website/lib/search.store";

const from = (qs: string) => {
  const p = new URLSearchParams(qs);
  return searchFromParams((n) => p.get(n));
};

describe("searchFromParams", () => {
  it("reads a complete search", () => {
    expect(from("checkIn=2027-02-10&checkOut=2027-02-12&adults=3&children=1&rooms=2")).toEqual({
      checkIn: "2027-02-10", checkOut: "2027-02-12", adults: 3, children: 1, rooms: 2,
    });
  });
  it("falls back to 2 adults, no children, 1 room", () => {
    expect(from("checkIn=2027-02-10&checkOut=2027-02-12")).toMatchObject({ adults: 2, children: 0, rooms: 1 });
  });
  it("is null when a date is missing or malformed", () => {
    expect(from("")).toBeNull();
    expect(from("checkIn=2027-02-10")).toBeNull();
    expect(from("checkIn=10-02-2027&checkOut=2027-02-12")).toBeNull();
  });
  it("keeps at least 1 adult and 1 room and ignores junk numbers", () => {
    expect(from("checkIn=2027-02-10&checkOut=2027-02-12&adults=0&rooms=0&children=abc")).toMatchObject({ adults: 1, rooms: 1, children: 0 });
    expect(from("checkIn=2027-02-10&checkOut=2027-02-12&adults=-3")).toMatchObject({ adults: 2 });
  });
});

describe("useSearchStore", () => {
  beforeEach(() => useSearchStore.getState().reset());

  it("starts empty with the default guests", () => {
    const s = useSearchStore.getState();
    expect(s.range).toEqual({ checkIn: "", checkOut: "" });
    expect(s.guests).toEqual(DEFAULT_GUESTS);
  });
  it("shares a change with every reader", () => {
    useSearchStore.getState().setRange({ checkIn: "2027-02-10", checkOut: "2027-02-12" });
    useSearchStore.getState().setGuests({ adults: 1, children: 2, rooms: 1 });
    const s = useSearchStore.getState();
    expect(s.range.checkOut).toBe("2027-02-12");
    expect(s.guests.children).toBe(2);
  });
  it("seeds from a search in the address", () => {
    useSearchStore.getState().seed({ checkIn: "2027-03-01", checkOut: "2027-03-04", adults: 2, children: 1, rooms: 1 });
    expect(useSearchStore.getState().range).toEqual({ checkIn: "2027-03-01", checkOut: "2027-03-04" });
    expect(useSearchStore.getState().guests).toEqual({ adults: 2, children: 1, rooms: 1 });
  });
  it("reset clears it again", () => {
    useSearchStore.getState().setRange({ checkIn: "2027-02-10", checkOut: "2027-02-12" });
    useSearchStore.getState().reset();
    expect(useSearchStore.getState().range.checkIn).toBe("");
  });
});
