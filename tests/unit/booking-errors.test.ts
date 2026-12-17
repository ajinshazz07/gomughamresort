import { describe, expect, it } from "vitest";
import { bookingErrorFor } from "@/features/bookings/lib/errors";

describe("bookingErrorFor", () => {
  it("maps sold out to 409 with the database message", () => {
    expect(bookingErrorFor({ code: "KR001", message: "Sorry, those dates just sold out. Please choose another room or dates." }))
      .toEqual({ status: 409, message: "Sorry, those dates just sold out. Please choose another room or dates." });
  });
  it("maps the other booking codes", () => {
    expect(bookingErrorFor({ code: "22023", message: "Check-out must be after check-in." })?.status).toBe(400);
    expect(bookingErrorFor({ code: "KR002", message: "This booking has expired. Please search again." })?.status).toBe(409);
    expect(bookingErrorFor({ code: "KR003", message: "You already have 3 bookings waiting." })?.status).toBe(429);
    expect(bookingErrorFor({ code: "42501", message: "Booking not found." })).toEqual({ status: 404, message: "Booking not found." });
    expect(bookingErrorFor({ code: "42501", message: "Sign in to book." })).toEqual({ status: 403, message: "Sign in to book." });
  });
  it("maps the payment codes to 409", () => {
    expect(bookingErrorFor({ code: "KR004", message: "This payment doesn't match the booking." }))
      .toEqual({ status: 409, message: "This payment doesn't match the booking." });
    expect(bookingErrorFor({ code: "KR005", message: "That's more than is left to refund." }))
      .toEqual({ status: 409, message: "That's more than is left to refund." });
  });
  it("leaves unknown errors alone (they become a generic 500)", () => {
    expect(bookingErrorFor({ code: "XX000", message: "internal detail" })).toBeNull();
    expect(bookingErrorFor({ message: "no code" })).toBeNull();
  });
});
