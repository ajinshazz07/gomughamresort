import type { BookingStatus } from "./status";

export type PaymentSummary = "none" | "created" | "paid" | "failed";
export type RefundSummary = "none" | "pending" | "processed" | "failed";
export type Snapshot = { status: BookingStatus; payment: PaymentSummary; refund: RefundSummary };

export type StepState = "done" | "current" | "todo" | "problem";
export type Step = { key: "booked" | "payment" | "confirmed" | "refund"; label: string; detail?: string; state: StepState };

/** One word for a booking's payment rows: a paid one wins, then an open order, then a failed attempt. */
export function summarisePayments(statuses: readonly string[]): PaymentSummary {
  if (statuses.includes("paid")) return "paid";
  if (statuses.includes("created")) return "created";
  if (statuses.includes("failed")) return "failed";
  return "none";
}

export function summariseRefunds(statuses: readonly string[]): RefundSummary {
  if (statuses.includes("pending")) return "pending";
  if (statuses.includes("failed")) return "failed";
  if (statuses.includes("processed")) return "processed";
  return "none";
}

/** The page keeps checking while the guest is waiting for a payment or a refund to arrive. */
export function shouldWatch(s: Snapshot): boolean {
  return s.status === "pending_payment" || s.refund === "pending";
}

const PAID: BookingStatus[] = ["confirmed", "checked_in", "checked_out"];

/** The guest-facing steps: Booking received, Payment, Confirmed, and a refund line when one exists. */
export function progressSteps(s: Snapshot): Step[] {
  const confirmed = PAID.includes(s.status);

  let payment: Step;
  if (confirmed || s.payment === "paid") payment = { key: "payment", label: "Payment received", state: "done" };
  else if (s.status === "failed" || (s.payment === "failed" && s.status !== "pending_payment")) {
    payment = { key: "payment", label: "Payment failed", detail: "You can book again.", state: "problem" };
  } else if (s.status === "expired") {
    payment = { key: "payment", label: "Payment window ended", detail: "The rooms were released.", state: "problem" };
  } else if (s.status === "pending_payment") {
    payment = { key: "payment", label: "Waiting for payment", detail: "This page updates by itself once the payment arrives.", state: "current" };
  } else payment = { key: "payment", label: "Payment", state: "todo" };

  const last: Step =
    s.status === "cancelled"
      ? { key: "confirmed", label: "Booking cancelled", state: "problem" }
      : { key: "confirmed", label: "Booking confirmed", state: confirmed ? "done" : "todo" };

  const steps: Step[] = [{ key: "booked", label: "Booking received", state: "done" }, payment, last];

  if (s.refund === "pending") steps.push({ key: "refund", label: "Refund in progress", detail: "Usually back in your account in 5 to 7 working days.", state: "current" });
  else if (s.refund === "processed") steps.push({ key: "refund", label: "Refund processed", state: "done" });
  else if (s.refund === "failed") steps.push({ key: "refund", label: "Refund needs attention", detail: "The resort will contact you.", state: "problem" });
  return steps;
}
