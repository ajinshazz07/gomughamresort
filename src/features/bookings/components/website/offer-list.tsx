import { BedIcon, UsersIcon } from "@/shared/ui/icons";
import Image from "next/image";
import Link from "next/link";
import { BookButton } from "@/features/bookings/components/website/book-button";
import { plural } from "@/shared/lib/format";
import type { HoldRequest } from "@/features/bookings/schemas/schemas";
import { MEAL_PLAN_LABELS } from "@/features/rooms/lib/meal-plans";
import { amenityIcon, roomFallbackImage } from "@/features/rooms/lib/room-visuals";
import type { PublicRoomType } from "@/features/rooms/services/public-rooms.service";
import { formatInr } from "@/shared/lib/money";
import type { AvailabilityQuery } from "@/features/rooms/schemas/schemas";
import type { AvailabilityOffer } from "@/features/availability/services/availability.service";

/** Room cards: photo, key facts and one row per rate plan, cheapest first. `rooms` supplies photos and amenities by slug. */
export function OfferList({ offers, query, roomType, rooms = [] }: { offers: AvailabilityOffer[]; query: AvailabilityQuery; roomType?: string; rooms?: PublicRoomType[] }) {
  const groups = new Map<string, AvailabilityOffer[]>();
  for (const o of offers) groups.set(o.roomTypeId, [...(groups.get(o.roomTypeId) ?? []), o]);

  return (
    <ul aria-label="Available rooms" className="grid gap-6">
      {[...groups.values()].map((plans) => {
        const first = plans[0];
        const sorted = [...plans].sort((a, b) => a.totalMinor - b.totalMinor);
        const room = rooms.find((r) => r.slug === first.roomTypeSlug);
        const photo = room?.images[0] ?? roomFallbackImage(first.roomTypeSlug, first.roomTypeName);
        const perNight = Math.round(sorted[0].totalMinor / Math.max(1, sorted[0].nights) / 100) * 100; // whole rupees, "from" price
        return (
          <li key={first.roomTypeId} className="grid overflow-hidden rounded-card border bg-card shadow-sm md:grid-cols-[17rem_1fr]">
            <Link href={`/rooms/${first.roomTypeSlug}`} className="group relative block aspect-[16/10] bg-muted md:aspect-auto md:min-h-full" aria-label={`${first.roomTypeName} photos and details`}>
              {photo ? <Image src={photo.url} alt={photo.alt} fill sizes="(min-width: 768px) 17rem, 100vw" className="object-cover transition-transform duration-500 group-hover:scale-105" /> : null}
              {first.roomsLeft <= 3 ? <span className="absolute top-3 left-3 rounded-full bg-kr-lemon px-3 py-1 text-xs font-semibold text-kr-charcoal shadow-sm">Only {first.roomsLeft} left</span> : null}
            </Link>
            <div className="grid content-start gap-4 p-5 md:p-6">
              <div className="grid gap-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="text-xl font-semibold">{first.roomTypeName}</h2>
                  <div className="text-right leading-tight">
                    <p className="text-xs text-muted-foreground">from</p>
                    <p className="text-xl font-semibold">{formatInr(perNight)}<span className="text-xs font-normal text-muted-foreground"> / night</span></p>
                  </div>
                </div>
                {room ? (
                  <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5"><UsersIcon className="size-4" aria-hidden="true" />Up to {room.maxOccupancy} guests</span>
                    <span className="inline-flex items-center gap-1.5"><BedIcon className="size-4" aria-hidden="true" />{room.maxAdults} adults, {room.maxChildren} {room.maxChildren === 1 ? "child" : "children"}</span>
                  </p>
                ) : null}
                {room?.amenities.length ? (
                  <ul aria-label={`${first.roomTypeName} amenities`} className="flex flex-wrap gap-2">
                    {room.amenities.slice(0, 5).map((a) => {
                      const Icon = amenityIcon(a);
                      return <li key={a} className="inline-flex items-center gap-1.5 rounded-full bg-kr-lilac/40 px-3 py-1 text-xs"><Icon weight="duotone" className="size-4 text-kr-primary" aria-hidden="true" />{a}</li>;
                    })}
                  </ul>
                ) : null}
                <Link href={`/rooms/${first.roomTypeSlug}`} className="justify-self-start text-sm font-medium text-kr-primary underline underline-offset-4">See photos and details</Link>
              </div>
              <ul className="grid gap-3">
                {sorted.map((o) => {
                  const request: HoldRequest = { ...query, ratePlanId: o.ratePlanId };
                  return (
                    <li key={o.ratePlanId} className="flex flex-wrap items-center justify-between gap-3 rounded-media bg-kr-mint/30 p-4">
                      <div className="grid gap-0.5">
                        <span className="font-medium">{o.ratePlanName}</span>
                        <span className="text-sm text-muted-foreground">{MEAL_PLAN_LABELS[o.mealPlan]}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-4">
                        <div className="grid text-right">
                          <span className="text-lg font-semibold">{formatInr(o.totalMinor)}</span>
                          <span className="text-xs text-muted-foreground">{plural(o.nights, "night")}, incl. GST</span>
                        </div>
                        <BookButton request={request} roomType={roomType} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
