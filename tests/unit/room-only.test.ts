import { describe, expect, it } from "vitest";
import { perNightMinor, pickRoomOnlyOffer } from "@/features/bookings/lib/room-only";
import type { AvailabilityOffer } from "@/features/availability/services/availability.service";

const offer = (mealPlan: AvailabilityOffer["mealPlan"], totalMinor: number): AvailabilityOffer => ({
  roomTypeId: "r", roomTypeName: "Room", roomTypeSlug: "room", ratePlanId: `${mealPlan}-id`, ratePlanName: mealPlan, mealPlan,
  nights: 2, roomsLeft: 3, subtotalMinor: totalMinor, taxMinor: 0, totalMinor, currency: "INR",
});

describe("pickRoomOnlyOffer", () => {
  it("picks Room only even when another plan is cheaper", () => {
    expect(pickRoomOnlyOffer([offer("breakfast", 100), offer("room_only", 200)])?.mealPlan).toBe("room_only");
  });
  it("never shows the breakfast plan when Room only exists", () => {
    expect(pickRoomOnlyOffer([offer("breakfast", 300), offer("room_only", 200)])?.ratePlanId).toBe("room_only-id");
  });
  it("falls back to the cheapest plan when a room has no Room only plan", () => {
    expect(pickRoomOnlyOffer([offer("half_board", 500), offer("breakfast", 300)])?.mealPlan).toBe("breakfast");
  });
  it("returns nothing for no offers", () => {
    expect(pickRoomOnlyOffer([])).toBeUndefined();
  });
});

describe("perNightMinor", () => {
  it("spreads the total over the nights and rounds to whole rupees", () => {
    expect(perNightMinor({ totalMinor: 1429616, nights: 2 })).toBe(714800);
  });
  it("treats zero nights as one", () => {
    expect(perNightMinor({ totalMinor: 500000, nights: 0 })).toBe(500000);
  });
});
