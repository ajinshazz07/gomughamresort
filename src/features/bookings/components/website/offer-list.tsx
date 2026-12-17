import Link from "next/link";
import { BookButton } from "@/features/bookings/components/website/book-button";
import { plural } from "@/shared/lib/format";
import type { HoldRequest } from "@/features/bookings/schemas/schemas";
import { MEAL_PLAN_LABELS } from "@/features/rooms/lib/meal-plans";
import { formatInr } from "@/shared/lib/money";
import type { AvailabilityQuery } from "@/features/rooms/schemas/schemas";
import type { AvailabilityOffer } from "@/features/availability/services/availability.service";

/** Offers grouped by room type, cheapest plan first; "N left" when only a few rooms remain. */
export function OfferList({ offers, query, roomType }: { offers: AvailabilityOffer[]; query: AvailabilityQuery; roomType?: string }) {
  const groups = new Map<string, AvailabilityOffer[]>();
  for (const o of offers) groups.set(o.roomTypeId, [...(groups.get(o.roomTypeId) ?? []), o]);

  return (
    <ul aria-label="Available rooms" className="grid gap-4">
      {[...groups.values()].map((plans) => {
        const first = plans[0];
        return (
          <li key={first.roomTypeId} className="grid gap-3 rounded-xl border p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold">{first.roomTypeName}</h2>
              <div className="flex items-baseline gap-3 text-sm">
                {first.roomsLeft <= 3 ? <span className="font-medium text-amber-700">{first.roomsLeft} left</span> : null}
                <Link href={`/rooms/${first.roomTypeSlug}`} className="underline underline-offset-4">About this room</Link>
              </div>
            </div>
            <ul className="grid gap-3">
              {[...plans].sort((a, b) => a.totalMinor - b.totalMinor).map((o) => {
                const request: HoldRequest = { ...query, ratePlanId: o.ratePlanId };
                return (
                  <li key={o.ratePlanId} className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                    <div className="grid gap-0.5">
                      <span className="font-medium">{o.ratePlanName}</span>
                      <span className="text-sm text-muted-foreground">{MEAL_PLAN_LABELS[o.mealPlan]}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      <div className="grid text-right">
                        <span className="text-lg font-semibold">{formatInr(o.totalMinor)}</span>
                        <span className="text-xs text-muted-foreground">for {plural(o.nights, "night")}, incl. GST</span>
                      </div>
                      <BookButton request={request} roomType={roomType} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
