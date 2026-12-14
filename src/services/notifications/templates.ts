import { MEAL_PLAN_LABELS } from "@/lib/rooms/meal-plans";
import { formatInr } from "@/lib/rooms/money";
import type { BookingView } from "@/services/bookings/bookings.service";

export type BookingEmailKind = "received" | "confirmed" | "cancelled";

const day = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" });
const dayLabel = (iso: string) => day.format(new Date(`${iso}T00:00:00Z`)).replaceAll(",", "");
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const INTRO: Record<BookingEmailKind, string> = {
  received: "We have your booking. It is waiting for payment; the resort will contact you to confirm it.",
  confirmed: "Your booking is confirmed. We look forward to welcoming you.",
  cancelled: "Your booking has been cancelled.",
};

/** Plain text and HTML for a booking email. Guest-entered text is escaped in the HTML. */
export function bookingEmail(kind: BookingEmailKind, b: BookingView, siteUrl: string) {
  const link = `${siteUrl.replace(/\/$/, "")}/my-bookings/${b.reference}`;
  const lines = [
    `Dear ${b.guestName ?? "guest"},`,
    "",
    INTRO[kind],
    "",
    `Booking ${b.reference}`,
    `${dayLabel(b.checkIn)} → ${dayLabel(b.checkOut)}, ${plural(b.nights, "night")}`,
    `${b.roomTypeName}, ${b.ratePlanName}: ${MEAL_PLAN_LABELS[b.mealPlan]}`,
    `${plural(b.adults, "adult")}, ${plural(b.children, "child", "children")}, ${plural(b.rooms, "room")}`,
    `Total ${formatInr(b.totalMinor)} (incl. GST ${formatInr(b.taxMinor)})`,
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
