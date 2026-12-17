import { partyLine, plural, resortDateTimeLabel, stayDateLabel as dayLabel } from "@/shared/lib/format";
import { MEAL_PLAN_LABELS } from "@/features/rooms/lib/meal-plans";
import { formatInr } from "@/shared/lib/money";
import type { BookingView } from "@/features/bookings/services/bookings.service";

export type BookingEmailKind = "received" | "confirmed" | "cancelled" | "refunded";

/** Payment details some emails mention: what was paid online (confirmed), what was refunded (refunded). */
export type BookingEmailExtra = {
  payment?: { amountMinor: number; providerPaymentId: string };
  refundMinor?: number;
};


function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const INTRO: Record<Exclude<BookingEmailKind, "refunded">, string> = {
  received: "We have your booking. It is waiting for payment.",
  confirmed: "Your booking is confirmed. We look forward to welcoming you.",
  cancelled: "Your booking has been cancelled.",
};

/** The deadline for a booking waiting for payment, in resort time, and where to pay. */
export function payBy(expiresAt: string, link: string): string {
  return `Pay online by ${resortDateTimeLabel(expiresAt)} (India time) to confirm it: ${link}`;
}

/** Plain text and HTML for a booking email. Guest-entered text is escaped in the HTML. */
export function bookingEmail(kind: BookingEmailKind, b: BookingView, siteUrl: string, extra: BookingEmailExtra = {}) {
  const link = `${siteUrl.replace(/\/$/, "")}/my-bookings/${b.reference}`;
  const intro =
    kind === "refunded"
      ? `We've refunded ${formatInr(extra.refundMinor ?? 0)} for booking ${b.reference}. It can take 5–7 working days to reach your account.`
      : INTRO[kind];
  const paid = kind === "confirmed" && extra.payment
    ? [`Paid ${formatInr(extra.payment.amountMinor)} online (Razorpay payment ${extra.payment.providerPaymentId})`]
    : [];
  const lines = [
    `Dear ${b.guestName ?? "guest"},`,
    "",
    intro,
    ...(kind === "received" && b.holdExpiresAt ? [payBy(b.holdExpiresAt, link)] : []),
    "",
    `Booking ${b.reference}`,
    `${dayLabel(b.checkIn)} → ${dayLabel(b.checkOut)}, ${plural(b.nights, "night")}`,
    `${b.roomTypeName}, ${b.ratePlanName}: ${MEAL_PLAN_LABELS[b.mealPlan]}`,
    partyLine(b),
    `Total ${formatInr(b.totalMinor)} (incl. GST ${formatInr(b.taxMinor)})`,
    ...paid,
    ...(b.cancellationPolicy ? ["", `Cancellation: ${b.cancellationPolicy}`] : []),
    "",
    `See your booking: ${link}`,
    "",
    "Kovalam Resort",
  ];
  const text = lines.join("\n");
  const html = `<!doctype html><html><body style="font-family:sans-serif;line-height:1.5">${lines
    .map((l) => (l === "" ? "<br>" : `<div>${escapeHtml(l)}</div>`))
    .join("")
    .replace(escapeHtml(link), `<a href="${escapeHtml(link)}">${escapeHtml(link)}</a>`)}</body></html>`;
  return { subject: `Booking ${b.reference} ${kind}`, text, html };
}
