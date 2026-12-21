import Link from "next/link";
import { ArrowLeftIcon, BedIcon, CalendarBlankIcon, MoonIcon, UsersIcon } from "@/shared/ui/icons";
import { BreakfastOption } from "@/features/bookings/components/website/breakfast-option";
import { GuestDetailsForm } from "@/features/bookings/components/website/guest-details-form";
import { HoldCountdown } from "@/features/bookings/components/website/hold-countdown";
import { PriceBreakdown } from "@/features/bookings/components/website/price-breakdown";
import { RoomGallery } from "@/features/rooms/components/website/room-gallery";
import { MEAL_PLAN_LABELS } from "@/features/rooms/lib/meal-plans";
import { amenityIcon, roomFallbackGallery } from "@/features/rooms/lib/room-visuals";
import type { PublicRoomType } from "@/features/rooms/services/public-rooms.service";
import type { BookingView, PlanQuote } from "@/features/bookings/services/bookings.service";
import type { GuestDetails } from "@/features/bookings/schemas/schemas";
import { formatInr } from "@/shared/lib/money";
import { partyLine, plural, resortTimeLabel, stayDateLabel } from "@/shared/lib/format";

/**
 * The held-booking page: the room (staggered photos, specs, amenities, policy) on the left and a sticky checkout card on
 * the right (hold timer, stay, optional breakfast, price, guest details). On phones the card follows the content and a
 * fixed bar at the bottom shows the total.
 */
export function CheckoutView({ booking, room, quotes, defaults }: { booking: BookingView; room: PublicRoomType | undefined; quotes: PlanQuote[]; defaults: GuestDetails }) {
  const photos = room ? (room.images.length ? room.images : roomFallbackGallery(room.slug, room.name)) : [];
  const roomOnly = quotes.find((q) => q.mealPlan === "room_only");
  const breakfast = quotes.find((q) => q.mealPlan === "breakfast");
  // Offered only while the booking is on one of the two plans and both can be priced for these dates.
  const breakfastOffer = roomOnly && breakfast && (booking.mealPlan === "room_only" || booking.mealPlan === "breakfast") ? { roomOnly, breakfast } : null;
  const extra = breakfastOffer ? breakfastOffer.breakfast.totalMinor - breakfastOffer.roomOnly.totalMinor : 0;
  const perNight = Math.round(extra / Math.max(1, booking.nights) / Math.max(1, booking.rooms) / 100) * 100;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-8 pb-28 sm:px-6 lg:pb-16">
      <Link href="/#accommodation" className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeftIcon className="size-4" aria-hidden="true" />Back to rooms
      </Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h1 className="wordmark text-2xl leading-tight md:text-4xl">{booking.roomTypeName}</h1>
        <p className="text-sm text-muted-foreground">Booking {booking.reference}</p>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-10 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="grid min-w-0 gap-10">
          {photos.length ? <RoomGallery images={photos} name={booking.roomTypeName} layout="stagger" /> : null}

          <section aria-labelledby="about-heading" className="grid gap-4">
            <h2 id="about-heading" className="text-xl font-semibold">About this room</h2>
            {room?.description ? <p className="leading-relaxed text-muted-foreground">{room.description}</p> : null}
            <ul className="flex flex-wrap gap-3 text-sm">
              <li className="inline-flex items-center gap-2 rounded-full bg-kr-lilac/40 px-4 py-2"><UsersIcon weight="duotone" className="size-4 text-kr-primary" aria-hidden="true" />{room ? `Up to ${room.maxOccupancy} guests` : partyLine(booking)}</li>
              {room ? <li className="inline-flex items-center gap-2 rounded-full bg-kr-lilac/40 px-4 py-2"><BedIcon weight="duotone" className="size-4 text-kr-primary" aria-hidden="true" />{room.maxAdults} adults, {room.maxChildren} {room.maxChildren === 1 ? "child" : "children"}</li> : null}
            </ul>
          </section>

          {room?.amenities.length ? (
            <section aria-labelledby="amenities-heading" className="grid gap-4">
              <h2 id="amenities-heading" className="text-xl font-semibold">What this room offers</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {room.amenities.map((a) => {
                  const Icon = amenityIcon(a);
                  return <li key={a} className="flex items-center gap-3 rounded-media border p-3 text-sm"><Icon weight="duotone" className="size-5 shrink-0 text-kr-primary" aria-hidden="true" />{a}</li>;
                })}
              </ul>
            </section>
          ) : null}

          {booking.cancellationPolicy ? (
            <section aria-labelledby="policy-heading" className="grid gap-2">
              <h2 id="policy-heading" className="text-xl font-semibold">Cancellation</h2>
              <p className="text-muted-foreground">{booking.cancellationPolicy}</p>
            </section>
          ) : null}
        </div>

        <aside id="checkout" aria-label="Your booking" className="scroll-mt-24 grid gap-5 rounded-card border bg-card p-5 shadow-sm sm:p-6 lg:sticky lg:top-28 lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto">
          <p className="rounded-media bg-kr-mint/40 p-3 text-sm">
            Held for you until {resortTimeLabel(booking.holdExpiresAt!)} (<HoldCountdown expiresAt={booking.holdExpiresAt!} /> left).
          </p>
          <div className="grid gap-2 text-sm">
            <p className="flex items-center gap-2 font-medium"><CalendarBlankIcon weight="duotone" className="size-4 text-kr-primary" aria-hidden="true" />{stayDateLabel(booking.checkIn)} → {stayDateLabel(booking.checkOut)}</p>
            <p className="flex items-center gap-2 text-muted-foreground"><MoonIcon weight="duotone" className="size-4 text-kr-primary" aria-hidden="true" />{plural(booking.nights, "night")}</p>
            <p className="flex items-center gap-2 text-muted-foreground"><UsersIcon weight="duotone" className="size-4 text-kr-primary" aria-hidden="true" />{partyLine(booking)}</p>
            <p className="flex items-center gap-2 text-muted-foreground"><BedIcon weight="duotone" className="size-4 text-kr-primary" aria-hidden="true" />{MEAL_PLAN_LABELS[booking.mealPlan]}</p>
          </div>
          {breakfastOffer ? (
            <BreakfastOption bookingId={booking.id} included={booking.mealPlan === "breakfast"} extraMinor={extra} perNightMinor={perNight} nights={booking.nights} />
          ) : null}
          <PriceBreakdown booking={booking} roomOnly={breakfastOffer?.roomOnly} />
          <hr />
          <GuestDetailsForm className="max-w-none" defaults={defaults} />
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t bg-background px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-12px_30px_-12px_rgba(0,0,0,0.25)] lg:hidden">
        <p className="leading-tight"><span className="block text-xs text-muted-foreground">Total incl. GST</span><span className="text-lg font-semibold">{formatInr(booking.totalMinor)}</span></p>
        <a href="#checkout" className="inline-flex min-h-11 items-center rounded-full bg-kr-primary px-6 text-sm font-medium text-white">Enter your details</a>
      </div>
    </div>
  );
}
