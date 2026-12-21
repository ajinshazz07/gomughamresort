import { describe, expect, it } from "vitest";
import { guestsLabel, monthGrid, pickDate } from "@/features/website/lib/date-range-pick";

describe("pickDate", () => {
  it("starts a range on the first click", () => {
    expect(pickDate({ checkIn: "", checkOut: "" }, "2027-02-10")).toEqual({ checkIn: "2027-02-10", checkOut: "" });
  });
  it("completes the range with a later day", () => {
    expect(pickDate({ checkIn: "2027-02-10", checkOut: "" }, "2027-02-12")).toEqual({ checkIn: "2027-02-10", checkOut: "2027-02-12" });
  });
  it("restarts when the day is earlier than or equal to check-in", () => {
    expect(pickDate({ checkIn: "2027-02-10", checkOut: "" }, "2027-02-08")).toEqual({ checkIn: "2027-02-08", checkOut: "" });
    expect(pickDate({ checkIn: "2027-02-10", checkOut: "" }, "2027-02-10")).toEqual({ checkIn: "2027-02-10", checkOut: "" });
  });
  it("restarts when the range is already complete", () => {
    expect(pickDate({ checkIn: "2027-02-10", checkOut: "2027-02-12" }, "2027-02-20")).toEqual({ checkIn: "2027-02-20", checkOut: "" });
  });
});

describe("guestsLabel", () => {
  it("counts children as guests and pluralises", () => {
    expect(guestsLabel(2, 0, 1)).toBe("2 Guests, 1 Room");
    expect(guestsLabel(1, 1, 2)).toBe("2 Guests, 2 Rooms");
    expect(guestsLabel(1, 0, 1)).toBe("1 Guest, 1 Room");
  });
});

describe("monthGrid", () => {
  it("lists every day of the month, Monday first, with null padding", () => {
    const feb = monthGrid(2027, 1);
    expect(feb.filter(Boolean)).toHaveLength(28);
    expect(feb[0]).toBe("2027-02-01");
    const mar = monthGrid(2027, 2);
    expect(mar[0]).toBe("2027-03-01");
    const jan = monthGrid(2027, 0);
    expect(jan.slice(0, 4)).toEqual([null, null, null, null]);
    expect(jan[4]).toBe("2027-01-01");
  });
});
