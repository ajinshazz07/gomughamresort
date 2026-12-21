import { partyLine, plural, stayDateLabel } from "@/shared/lib/format";
import { MEAL_PLAN_LABELS } from "@/features/rooms/lib/meal-plans";
import { formatInr } from "@/shared/lib/money";
import type { BookingView } from "@/features/bookings/services/bookings.service";

/** The stay, room, guests and price of a booking. */
export function BookingSummary({ booking: b }: { booking: BookingView }) {
  const rows: [string, string][] = [
    ["Stay", `${stayDateLabel(b.checkIn)} → ${stayDateLabel(b.checkOut)} (${plural(b.nights, "night")})`],
    ["Room", b.roomTypeName],
    ["Plan", `${b.ratePlanName}: ${MEAL_PLAN_LABELS[b.mealPlan]}`],
    ["Guests", partyLine(b)],
    ["Room price", formatInr(b.subtotalMinor)],
    ["GST", formatInr(b.taxMinor)],
    ["Total", formatInr(b.totalMinor)],
  ];
  return (
    <section className="grid gap-3 rounded-card border p-4">
      <dl className="grid gap-2 text-sm sm:grid-cols-[9rem_1fr]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className={k === "Total" ? "font-semibold" : undefined}>{v}</dd>
          </div>
        ))}
      </dl>
      {b.cancellationPolicy ? <p className="text-sm text-muted-foreground">Cancellation: {b.cancellationPolicy}</p> : null}
    </section>
  );
}
