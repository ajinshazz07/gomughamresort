import { describe, expect, it } from "vitest";
import { bookingEmail } from "@/server/notifications/templates";
import type { BookingView } from "@/features/bookings/services/bookings.service";

const sample: BookingView = {
  id: "b1", reference: "KR-ABC234", status: "confirmed", statusLabel: "Confirmed", checkIn: "2026-12-21", checkOut: "2026-12-23", nights: 2,
  adults: 2, children: 1, rooms: 1, roomTypeId: "rt", roomTypeName: "Deluxe Sea View", ratePlanName: "Bed and breakfast", mealPlan: "breakfast",
  cancellationPolicy: "Free cancellation up to 7 days before arrival.", subtotalMinor: 1300000, taxMinor: 65000, totalMinor: 1365000,
  currency: "INR", guestName: "<b>Ann</b>", guestEmail: "ann@example.test", guestPhone: "+91 98470 11111", specialRequests: "",
  holdExpiresAt: null, holdOpen: false, canCancel: false, createdAt: "2026-12-14T10:00:00Z",
};

describe("bookingEmail", () => {
  it("confirmed: subject, stay, total, policy and link", () => {
    const m = bookingEmail("confirmed", sample, "https://kovalam.example");
    expect(m.subject).toBe("Booking KR-ABC234 confirmed");
    expect(m.text).toContain("Mon 21 Dec 2026 → Wed 23 Dec 2026, 2 nights");
    expect(m.text).toContain("Deluxe Sea View, Bed and breakfast: Breakfast included (CP)");
    expect(m.text).toContain("2 adults, 1 child, 1 room");
    expect(m.text).toContain("Total ₹13,650 (incl. GST ₹650)");
    expect(m.text).toContain("Free cancellation up to 7 days before arrival.");
    expect(m.text).toContain("https://kovalam.example/my-bookings/KR-ABC234");
  });
  it("received and cancelled subjects", () => {
    expect(bookingEmail("received", sample, "http://x").subject).toBe("Booking KR-ABC234 received");
    expect(bookingEmail("cancelled", sample, "http://x").subject).toBe("Booking KR-ABC234 cancelled");
  });
  it("received: says to pay online by the end of the window, with the link to pay", () => {
    const m = bookingEmail("received", { ...sample, status: "pending_payment", holdExpiresAt: "2026-12-15T10:30:00Z" }, "http://x/");
    expect(m.text).toContain("Pay online by 15 Dec 2026, 16:00 (India time) to confirm it: http://x/my-bookings/KR-ABC234");
    expect(m.text).not.toContain("The resort will contact you");
  });
  it("escapes guest text in HTML", () => {
    const m = bookingEmail("confirmed", sample, "http://x");
    expect(m.html).toContain("&lt;b&gt;Ann&lt;/b&gt;");
    expect(m.html).not.toContain("<b>Ann</b>");
  });
  it("confirmed: says what was paid online when there is a payment", () => {
    const m = bookingEmail("confirmed", sample, "http://x", { payment: { amountMinor: 1365000, providerPaymentId: "pay_ABC123" } });
    expect(m.text).toContain("Paid ₹13,650 online (Razorpay payment pay_ABC123)");
    expect(bookingEmail("confirmed", sample, "http://x").text).not.toContain("Paid");
  });
  it("refunded: the amount and how long it takes", () => {
    const m = bookingEmail("refunded", sample, "http://x", { refundMinor: 500050 });
    expect(m.subject).toBe("Booking KR-ABC234 refunded");
    expect(m.text).toContain("We've refunded ₹5,000.50 for booking KR-ABC234. It can take 5–7 working days to reach your account.");
  });
});
