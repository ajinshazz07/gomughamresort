import { describe, expect, it } from "vitest";
import { cardDate, guestsText, rememberedStay, roomsText } from "@/features/bookings/lib/stay-card";

const guests = { adults: 3, children: 1, rooms: 2 };

describe("rememberedStay: dates picked earlier in the visit, for a room page whose address has none", () => {
  it("carries complete, future dates with their guests", () => {
    expect(rememberedStay({ checkIn: "2027-02-10", checkOut: "2027-02-12" }, guests, "2026-12-31"))
      .toEqual({ checkIn: "2027-02-10", checkOut: "2027-02-12", ...guests });
  });
  it("is null while a date is missing", () => {
    expect(rememberedStay({ checkIn: "2027-02-10", checkOut: "" }, guests, "2026-12-31")).toBeNull();
  });
  it("is null for dates already past", () => {
    expect(rememberedStay({ checkIn: "2026-12-01", checkOut: "2026-12-03" }, guests, "2026-12-31")).toBeNull();
  });
});

describe("card labels", () => {
  it("writes dates short, without the year", () => {
    expect(cardDate("2026-12-29")).toBe("Tue, 29 Dec");
    expect(cardDate("2027-02-01")).toBe("Mon, 1 Feb");
  });
  it("names adults and children", () => {
    expect(guestsText(2, 0)).toBe("2 Adults, 0 Child");
    expect(guestsText(1, 1)).toBe("1 Adult, 1 Child");
    expect(guestsText(2, 2)).toBe("2 Adults, 2 Children");
  });
  it("names rooms", () => {
    expect(roomsText(1)).toBe("1 Room");
    expect(roomsText(3)).toBe("3 Rooms");
  });
});
