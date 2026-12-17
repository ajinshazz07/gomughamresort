import { describe, expect, it } from "vitest";
import { refundRequestSchema, rupeesToPaise } from "@/features/payments/schemas/refund-schema";

const payment = "c5000000-0000-4000-8000-000000000001";
const FORMAT = "Enter an amount in rupees, with at most 2 decimals.";

describe("rupeesToPaise", () => {
  it("converts whole rupees and up to 2 decimals with integer maths", () => {
    expect(rupeesToPaise("5000")).toBe(500000);
    expect(rupeesToPaise("10.5")).toBe(1050);
    expect(rupeesToPaise("10.05")).toBe(1005);
    expect(rupeesToPaise("0.01")).toBe(1);
    // 0.1 + 0.2 style float errors must not appear
    expect(rupeesToPaise("1234567.89")).toBe(123456789);
  });

  it("allows the rupee sign, commas and spaces staff may type", () => {
    expect(rupeesToPaise("₹5,000.50")).toBe(500050);
    expect(rupeesToPaise(" 13,650 ")).toBe(1365000);
  });

  it("refuses anything that isn't a plain amount", () => {
    for (const bad of ["10.005", "abc", "-5", "5e3", "1.2.3", ".", "10."]) expect(rupeesToPaise(bad)).toBeNull();
  });
});

describe("refundRequestSchema", () => {
  it("gives the amount in paise and a trimmed reason", () => {
    const r = refundRequestSchema.safeParse({ paymentId: payment, amount: "5000", reason: "  Guest left early  " });
    expect(r.success && r.data).toEqual({ paymentId: payment, amountMinor: 500000, reason: "Guest left early" });
  });

  it("explains a bad amount", () => {
    const r = refundRequestSchema.safeParse({ paymentId: payment, amount: "10.005", reason: "Typo" });
    expect(!r.success && r.error.issues[0].message).toBe(FORMAT);
  });

  it("needs an amount above zero", () => {
    for (const amount of ["", "0", "0.00"]) {
      const r = refundRequestSchema.safeParse({ paymentId: payment, amount, reason: "Guest asked" });
      expect(!r.success && r.error.issues[0].message).toBe("Enter an amount to refund.");
    }
  });

  it("refuses more than ₹1,00,00,000 at once", () => {
    const r = refundRequestSchema.safeParse({ paymentId: payment, amount: "10000000.01", reason: "Guest asked" });
    expect(!r.success && r.error.issues[0].message).toBe("That amount is too large.");
  });

  it("needs a reason of 3 to 300 characters", () => {
    for (const reason of ["", "  ab ", "x".repeat(301)]) {
      const r = refundRequestSchema.safeParse({ paymentId: payment, amount: "100", reason });
      expect(!r.success && r.error.issues[0].message).toBe("Give a reason (3 to 300 characters).");
    }
  });

  it("needs a payment id", () => {
    const r = refundRequestSchema.safeParse({ paymentId: "nope", amount: "100", reason: "Guest asked" });
    expect(!r.success && r.error.issues[0].message).toBe("Payment not found.");
  });
});
