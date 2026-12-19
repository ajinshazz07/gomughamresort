import { describe, expect, it } from "vitest";
import { buildWhatsAppMessage, whatsAppUrl } from "@/features/contact/lib/whatsapp";
import { enquirySchema } from "@/features/contact/schemas/enquiry";

const valid = { name: "Asha", phone: "+91 98765 43210", message: "Is a cottage free in March?" };

describe("enquirySchema", () => {
  it("accepts the required fields alone", () => {
    expect(enquirySchema.safeParse(valid).success).toBe(true);
  });
  it("accepts empty optional fields from the form", () => {
    expect(enquirySchema.safeParse({ ...valid, email: "", checkIn: "", checkOut: "", guests: "" }).success).toBe(true);
  });
  it("requires a name, a valid phone and a message", () => {
    expect(enquirySchema.safeParse({ ...valid, name: " " }).success).toBe(false);
    expect(enquirySchema.safeParse({ ...valid, phone: "abc" }).success).toBe(false);
    expect(enquirySchema.safeParse({ ...valid, message: "" }).success).toBe(false);
  });
  it("rejects a bad email, bad guest count and check-out before check-in", () => {
    expect(enquirySchema.safeParse({ ...valid, email: "nope" }).success).toBe(false);
    expect(enquirySchema.safeParse({ ...valid, guests: 0 }).success).toBe(false);
    expect(enquirySchema.safeParse({ ...valid, checkIn: "2027-03-10", checkOut: "2027-03-09" }).success).toBe(false);
  });
  it("turns a guest count typed in the form into a number", () => {
    const r = enquirySchema.parse({ ...valid, guests: "3" });
    expect(r.guests).toBe(3);
  });
});

describe("WhatsApp helpers", () => {
  it("builds a message from what is filled in and skips the rest", () => {
    const text = buildWhatsAppMessage("Gomugham", { ...valid, guests: 2, checkIn: "2027-03-10" });
    expect(text).toContain("Hello Gomugham");
    expect(text).toContain("Name: Asha");
    expect(text).toContain("Guests: 2");
    expect(text).toContain("Check-in: 2027-03-10");
    expect(text).not.toContain("Check-out");
    expect(text).not.toContain("Email");
  });
  it("makes a wa.me link with only the digits of the number", () => {
    const url = whatsAppUrl("+91 98765-43210", "Hi & bye\nline 2");
    expect(url).toBe("https://wa.me/919876543210?text=Hi%20%26%20bye%0Aline%202");
  });
  it("returns null when the number has no digits", () => {
    expect(whatsAppUrl("", "hi")).toBeNull();
  });
});
