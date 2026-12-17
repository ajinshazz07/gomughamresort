import { describe, expect, it } from "vitest";
import { progressSteps, shouldWatch, summarisePayments, summarisePayments as sp, summariseRefunds, type Snapshot } from "@/features/bookings/lib/progress";

const snap = (over: Partial<Snapshot>): Snapshot => ({ status: "pending_payment", payment: "created", refund: "none", ...over });
const states = (s: Snapshot) => progressSteps(s).map((x) => `${x.key}:${x.state}`);

describe("summarisePayments", () => {
  it("prefers paid, then an open order, then failed", () => {
    expect(summarisePayments([])).toBe("none");
    expect(summarisePayments(["failed", "paid"])).toBe("paid");
    expect(summarisePayments(["failed", "created"])).toBe("created");
    expect(sp(["failed"])).toBe("failed");
  });
});

describe("summariseRefunds", () => {
  it("shows pending first, then failed, then processed", () => {
    expect(summariseRefunds([])).toBe("none");
    expect(summariseRefunds(["processed", "pending"])).toBe("pending");
    expect(summariseRefunds(["processed", "failed"])).toBe("failed");
    expect(summariseRefunds(["processed"])).toBe("processed");
  });
});

describe("shouldWatch", () => {
  it("watches while payment is awaited or a refund is pending", () => {
    expect(shouldWatch(snap({}))).toBe(true);
    expect(shouldWatch(snap({ status: "cancelled", payment: "paid", refund: "pending" }))).toBe(true);
  });
  it("stops once the booking and any refund are settled", () => {
    expect(shouldWatch(snap({ status: "confirmed", payment: "paid" }))).toBe(false);
    expect(shouldWatch(snap({ status: "failed", payment: "failed" }))).toBe(false);
    expect(shouldWatch(snap({ status: "expired", payment: "none" }))).toBe(false);
    expect(shouldWatch(snap({ status: "cancelled", payment: "paid", refund: "processed" }))).toBe(false);
  });
});

describe("progressSteps", () => {
  it("shows payment as the current step while waiting", () => {
    expect(states(snap({}))).toEqual(["booked:done", "payment:current", "confirmed:todo"]);
  });
  it("shows every step done once confirmed", () => {
    expect(states(snap({ status: "confirmed", payment: "paid" }))).toEqual(["booked:done", "payment:done", "confirmed:done"]);
  });
  it("flags a failed payment", () => {
    expect(states(snap({ status: "failed", payment: "failed" }))).toEqual(["booked:done", "payment:problem", "confirmed:todo"]);
  });
  it("flags an expired payment window", () => {
    expect(states(snap({ status: "expired", payment: "none" }))).toEqual(["booked:done", "payment:problem", "confirmed:todo"]);
  });
  it("flags a cancelled booking", () => {
    expect(states(snap({ status: "cancelled", payment: "none" }))).toEqual(["booked:done", "payment:todo", "confirmed:problem"]);
  });
  it("adds a refund step with its own state", () => {
    expect(states(snap({ status: "cancelled", payment: "paid", refund: "pending" })).at(-1)).toBe("refund:current");
    expect(states(snap({ status: "cancelled", payment: "paid", refund: "processed" })).at(-1)).toBe("refund:done");
    expect(states(snap({ status: "cancelled", payment: "paid", refund: "failed" })).at(-1)).toBe("refund:problem");
  });
  it("uses plain labels", () => {
    const labels = progressSteps(snap({ status: "confirmed", payment: "paid" })).map((x) => x.label);
    expect(labels).toEqual(["Booking received", "Payment received", "Booking confirmed"]);
  });
});
