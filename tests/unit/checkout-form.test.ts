import { describe, expect, it } from "vitest";
import { checkoutFormSchema, composeRequests, splitPhone, toGuestDetails } from "@/features/bookings/lib/checkout-form";

const form = {
  guestName: "Asha Nair", guestEmail: "asha@example.com", countryCode: "+91", phoneNumber: "98470 22222",
  arrivalTime: "", occasion: "", dietary: "", specialRequests: "",
};

describe("splitPhone", () => {
  it("separates a known country code from the number", () => {
    expect(splitPhone("+91 98470 22222")).toEqual({ countryCode: "+91", phoneNumber: "98470 22222" });
    expect(splitPhone("+971501234567")).toEqual({ countryCode: "+971", phoneNumber: "501234567" });
  });
  it("assumes India when there is no code", () => {
    expect(splitPhone("98470 22222")).toEqual({ countryCode: "+91", phoneNumber: "98470 22222" });
    expect(splitPhone("")).toEqual({ countryCode: "+91", phoneNumber: "" });
  });
  it("keeps an unlisted code by leaving the whole number in the box", () => {
    expect(splitPhone("+358 401234567")).toEqual({ countryCode: "", phoneNumber: "+358 401234567" });
  });
});

describe("composeRequests", () => {
  it("adds the filled preferences as labelled lines before the free text", () => {
    expect(composeRequests({ arrivalTime: "14:00 - 16:00", occasion: "Anniversary", dietary: "Vegetarian", specialRequests: "High floor" }))
      .toBe("Arrival: 14:00 - 16:00\nOccasion: Anniversary\nDietary: Vegetarian\nHigh floor");
  });
  it("is empty when nothing is filled in", () => {
    expect(composeRequests({ arrivalTime: "", occasion: " ", dietary: "", specialRequests: "" })).toBe("");
  });
});

describe("checkoutFormSchema", () => {
  const errorFields = (v: typeof form) => checkoutFormSchema.safeParse(v).error?.issues.map((i) => i.path[0]) ?? [];
  it("accepts a form with no preferences", () => {
    expect(errorFields(form)).toEqual([]);
  });
  it("reports a bad number on the number box", () => {
    expect(errorFields({ ...form, phoneNumber: "12" })).toEqual(["phoneNumber"]);
  });
  it("reports requests that are too long once the preferences are added", () => {
    expect(errorFields({ ...form, occasion: "Birthday", specialRequests: "x".repeat(495) })).toEqual(["specialRequests"]);
  });
  it("turns the form into what the server takes", () => {
    expect(toGuestDetails("id-1", { ...form, occasion: "Birthday" })).toEqual({
      bookingId: "id-1", guestName: "Asha Nair", guestEmail: "asha@example.com", guestPhone: "+91 98470 22222",
      specialRequests: "Occasion: Birthday",
    });
  });
});
