import { formatInr } from "@/shared/lib/money";
import { plural } from "@/shared/lib/format";
import type { BookingView, PlanQuote } from "@/features/bookings/services/bookings.service";

/**
 * Room price, breakfast (when chosen), GST and total. `roomOnly` is the Room only quote for the same stay; with it
 * the breakfast part of the price is shown on its own line, without it the room line carries the whole subtotal.
 */
export function PriceBreakdown({ booking: b, roomOnly }: { booking: BookingView; roomOnly?: PlanQuote }) {
  const hasBreakfast = b.mealPlan === "breakfast" && roomOnly !== undefined;
  const room = hasBreakfast ? roomOnly.subtotalMinor : b.subtotalMinor;
  const rooms = b.rooms > 1 ? ` × ${plural(b.rooms, "room")}` : "";
  const nightly = Math.round(room / Math.max(1, b.nights) / Math.max(1, b.rooms) / 100) * 100;
  const rows: [string, number][] = [[`Room (${formatInr(nightly)} × ${plural(b.nights, "night")}${rooms})`, room]];
  if (hasBreakfast) rows.push(["Breakfast", b.subtotalMinor - roomOnly.subtotalMinor]);
  rows.push(["GST", b.taxMinor]);
  return (
    <dl className="grid gap-2 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4"><dt className="text-muted-foreground">{k}</dt><dd>{formatInr(v)}</dd></div>
      ))}
      <div className="flex justify-between gap-4 border-t pt-3 text-base font-semibold"><dt>Total</dt><dd>{formatInr(b.totalMinor)}</dd></div>
    </dl>
  );
}
