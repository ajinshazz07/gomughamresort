import { describe, expect, it } from "vitest";
import { guestDetailsSchema, holdRequestSchema } from "@/features/bookings/schemas/schemas";
import { BOOKING_STATUS_LABELS } from "@/features/bookings/lib/status";

const plan = "e5000000-0000-4000-8000-000000000001";
const booking = "b5000000-0000-4000-8000-000000000001";

describe("holdRequestSchema", () => {
  it("accepts a valid hold and fills children and rooms", () => {
    const r = holdRequestSchema.safeParse({ ratePlanId: plan, checkIn: "2027-01-10", checkOut: "2027-01-12", adults: "2" });
    expect(r.success && r.data).toEqual({ ratePlanId: plan, checkIn: "2027-01-10", checkOut: "2027-01-12", adults: 2, children: 0, rooms: 1 });
  });
  it("needs a plan", () => {
    const r = holdRequestSchema.safeParse({ checkIn: "2027-01-10", checkOut: "2027-01-12", adults: 2 });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe("Choose a room and plan.");
  });
  it("ignores price fields sent by the client", () => {
    const r = holdRequestSchema.parse({ ratePlanId: plan, checkIn: "2027-01-10", checkOut: "2027-01-12", adults: 2, totalMinor: 1 });
    expect(r).not.toHaveProperty("totalMinor");
  });
  it("parsed output parses again to the same value (client and server both parse)", () => {
    const once = holdRequestSchema.parse({ ratePlanId: plan, checkIn: "2027-01-10", checkOut: "2027-01-12", adults: "3", children: "", rooms: "2" });
    expect(holdRequestSchema.parse(once)).toEqual(once);
  });
});

describe("guestDetailsSchema", () => {
  const ok = { bookingId: booking, guestName: "  Ann Mary ", guestEmail: "ann@example.com", guestPhone: "+91 98470 11111" };
  it("trims and defaults special requests", () => {
    expect(guestDetailsSchema.parse(ok)).toEqual({ ...ok, guestName: "Ann Mary", specialRequests: "" });
  });
  it("explains a bad phone and a bad email", () => {
    const r = guestDetailsSchema.safeParse({ ...ok, guestPhone: "call me", guestEmail: "ann" });
    expect(r.error?.issues.map((i) => i.message).sort()).toEqual(["Enter a valid email address.", "Enter a valid phone number."]);
  });
  it("limits special requests to 500 characters", () => {
    expect(guestDetailsSchema.safeParse({ ...ok, specialRequests: "x".repeat(501) }).success).toBe(false);
  });
  it("is idempotent", () => {
    const once = guestDetailsSchema.parse(ok);
    expect(guestDetailsSchema.parse(once)).toEqual(once);
  });
});

describe("status labels", () => {
  it("names every status", () => {
    expect(BOOKING_STATUS_LABELS).toEqual({
      hold: "Held", pending_payment: "Waiting for payment", confirmed: "Confirmed", cancelled: "Cancelled",
      failed: "Payment failed", expired: "Expired", checked_in: "Checked in", checked_out: "Checked out",
    });
  });
});
