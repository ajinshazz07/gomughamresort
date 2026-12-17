import { describe, expect, it } from "vitest";
import {
  availabilityQuerySchema, bulkRatePriceMinor, bulkInventorySchema, bulkRateSchema, ratePlanSchema, roomSchema, roomTypeSchema,
} from "@/features/rooms/schemas/schemas";

const roomType = {
  name: "Deluxe Sea View", slug: "deluxe-sea-view", description: "", maxAdults: 2, maxChildren: 1, maxOccupancy: 3,
  amenities: ["Sea view", "AC"], imageIds: [], sortOrder: 0, active: true,
};
const PLAN = "6f1c2d3e-4b5a-4c6d-8e7f-9a0b1c2d3e4f";

describe("roomTypeSchema", () => {
  it("accepts a valid room type", () => {
    expect(roomTypeSchema.safeParse(roomType).success).toBe(true);
  });
  it("keeps maximum guests between adults and adults + children", () => {
    const r = roomTypeSchema.safeParse({ ...roomType, maxOccupancy: 4 });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0].message).toBe("Maximum guests must be between the adult limit and adults + children.");
    expect(r.error!.issues[0].path).toEqual(["maxOccupancy"]);
    expect(roomTypeSchema.safeParse({ ...roomType, maxOccupancy: 1 }).success).toBe(false);
  });
  it("limits amenities to 30 short items and drops blanks", () => {
    expect(roomTypeSchema.parse({ ...roomType, amenities: [" AC ", "", "Wi-Fi"] }).amenities).toEqual(["AC", "Wi-Fi"]);
    expect(roomTypeSchema.safeParse({ ...roomType, amenities: ["x".repeat(41)] }).success).toBe(false);
    expect(roomTypeSchema.safeParse({ ...roomType, amenities: Array.from({ length: 31 }, (_, i) => `a${i}`) }).success).toBe(false);
  });
});

describe("roomSchema and ratePlanSchema", () => {
  it("requires a room number of at most 10 characters", () => {
    expect(roomSchema.safeParse({ roomTypeId: PLAN, roomNumber: "101", floor: "1", notes: "" }).success).toBe(true);
    expect(roomSchema.safeParse({ roomTypeId: PLAN, roomNumber: "", floor: "", notes: "" }).success).toBe(false);
    expect(roomSchema.safeParse({ roomTypeId: PLAN, roomNumber: "12345678901", floor: "", notes: "" }).success).toBe(false);
  });
  it("accepts the four meal plans only", () => {
    const plan = { roomTypeId: PLAN, name: "Breakfast", mealPlan: "breakfast", cancellationPolicy: "", sortOrder: 0, active: true };
    expect(ratePlanSchema.safeParse(plan).success).toBe(true);
    expect(ratePlanSchema.safeParse({ ...plan, mealPlan: "buffet" }).success).toBe(false);
  });
});

describe("bulkRateSchema", () => {
  const base = { ratePlanId: PLAN, from: "2027-01-01", to: "2027-01-14", weekdays: [5, 6] };
  it("needs something to change", () => {
    const r = bulkRateSchema.safeParse({ ...base, closedToArrival: "unchanged", stopSell: "unchanged" });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0].message).toBe("Choose something to change.");
  });
  it("turns the rupee price into paise", () => {
    expect(bulkRatePriceMinor(bulkRateSchema.parse({ ...base, price: "7,500" }))).toBe(750000);
    expect(bulkRatePriceMinor(bulkRateSchema.parse({ ...base, stopSell: "yes" }))).toBeUndefined();
  });
  it("parses its own output again unchanged (client parses, then the server parses again)", () => {
    const once = bulkRateSchema.parse({ ...base, price: "7,500", minStay: "2" });
    expect(bulkRateSchema.parse(once)).toEqual(once);
  });
  it("refuses a price that is not rupees", () => {
    const r = bulkRateSchema.safeParse({ ...base, price: "abc" });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0].message).toBe("Enter a price in rupees, like 6500.");
  });
  it("needs at least one weekday and an end on or after the start", () => {
    expect(bulkRateSchema.safeParse({ ...base, weekdays: [], stopSell: "yes" }).success).toBe(false);
    const r = bulkRateSchema.safeParse({ ...base, to: "2026-12-31", stopSell: "yes" });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0].message).toBe("The end date must be on or after the start date.");
  });
  it("min stay is 1 to 30", () => {
    expect(bulkRateSchema.safeParse({ ...base, minStay: 31 }).success).toBe(false);
    expect(bulkRateSchema.parse({ ...base, minStay: 2 }).minStay).toBe(2);
  });
});

describe("bulkInventorySchema", () => {
  const base = { roomTypeId: PLAN, from: "2027-01-01", to: "2027-01-03", weekdays: [1, 2, 3, 4, 5, 6, 7] };
  it("accepts 'default' as total rooms", () => {
    expect(bulkInventorySchema.parse({ ...base, totalRooms: "default" }).totalRooms).toBe("default");
  });
  it("needs something to change and keeps adjustments in range", () => {
    expect(bulkInventorySchema.safeParse(base).success).toBe(false);
    expect(bulkInventorySchema.safeParse({ ...base, manualAdjustment: -51 }).success).toBe(false);
    expect(bulkInventorySchema.safeParse({ ...base, outOfOrder: -1 }).success).toBe(false);
    expect(bulkInventorySchema.parse({ ...base, outOfOrder: 0 }).outOfOrder).toBe(0);
  });
});

describe("availabilityQuerySchema", () => {
  it("coerces query-string values", () => {
    expect(availabilityQuerySchema.parse({ checkIn: "2027-01-01", checkOut: "2027-01-03", adults: "2", children: "0", rooms: "1" }))
      .toEqual({ checkIn: "2027-01-01", checkOut: "2027-01-03", adults: 2, children: 0, rooms: 1 });
  });
  it("defaults children to 0 and rooms to 1", () => {
    expect(availabilityQuerySchema.parse({ checkIn: "2027-01-01", checkOut: "2027-01-03", adults: "2" }))
      .toMatchObject({ children: 0, rooms: 1 });
  });
  it("refuses bad dates and numbers", () => {
    for (const q of [
      { checkIn: "2027-13-01", checkOut: "2027-01-03", adults: "2" },
      { checkIn: "2027-02-30", checkOut: "2027-03-03", adults: "2" },
      { checkIn: "2027-01-01", checkOut: "2027-01-03", adults: "abc" },
      { checkIn: "2027-01-01", checkOut: "2027-01-03", adults: "2", rooms: "6" },
    ]) expect(availabilityQuerySchema.safeParse(q).success).toBe(false);
  });
});
