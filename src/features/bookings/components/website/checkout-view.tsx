import Image from "next/image";
import Link from "next/link";
import { ArrowLeftIcon, BedIcon, CalendarBlankIcon, MoonIcon, UsersIcon } from "@/shared/ui/icons";
import { Button } from "@/shared/ui/button";
import { BreakfastOption } from "@/features/bookings/components/website/breakfast-option";
import { CheckoutSteps } from "@/features/bookings/components/website/checkout-steps";
import { CheckoutTrust } from "@/features/bookings/components/website/checkout-trust";
import { GUEST_FORM_ID, GuestDetailsForm } from "@/features/bookings/components/website/guest-details-form";
import { HoldCountdown } from "@/features/bookings/components/website/hold-countdown";
import { PriceBreakdown } from "@/features/bookings/components/website/price-breakdown";
import { SummaryToggle } from "@/features/bookings/components/website/summary-toggle";
import { MEAL_PLAN_LABELS } from "@/features/rooms/lib/meal-plans";
import { roomFallbackImage } from "@/features/rooms/lib/room-visuals";
import type { PublicRoomType } from "@/features/rooms/services/public-rooms.service";
import type { BookingView, PlanQuote } from "@/features/bookings/services/bookings.service";
import type { GuestDetails } from "@/features/bookings/schemas/schemas";
import { formatInr } from "@/shared/lib/money";
import { partyLine, plural, resortTimeLabel, stayDateLabel } from "@/shared/lib/format";

/**
 * Step 2 of checkout for a held booking: guest form on the left, a sticky summary with the price on the right. On phones
 * the summary comes first, folded away, and a fixed bar at the bottom keeps the total and "Confirm & Pay" in reach.
 */
export function CheckoutView({ booking, room, quotes, defaults }: { booking: BookingView; room: PublicRoomType | undefined; quotes: PlanQuote[]; defaults: GuestDetails }) {
  const photo = room ? (room.images[0] ?? roomFallbackImage(room.slug, room.name)) : undefined;
  const roomOnly = quotes.find((q) => q.mealPlan === "room_only");
  const breakfast = quotes.find((q) => q.mealPlan === "breakfast");
  // Offered only while the booking is on one of the two plans and both can be priced for these dates.
  const breakfastOffer = roomOnly && breakfast && (booking.mealPlan === "room_only" || booking.mealPlan === "breakfast") ? { roomOnly, breakfast } : null;
  const extra = breakfastOffer ? breakfastOffer.breakfast.totalMinor - breakfastOffer.roomOnly.totalMinor : 0;
  const perNight = Math.round(extra / Math.max(1, booking.nights) / Math.max(1, booking.rooms) / 100) * 100;
  const total = formatInr(booking.totalMinor);
  const stay = new URLSearchParams({
    checkIn: booking.checkIn, checkOut: booking.checkOut,
    adults: String(booking.adults), children: String(booking.children), rooms: String(booking.rooms),
  });
  const back = room ? `/book/room/${room.slug}?${stay}` : "/#accommodation";
  const line = "flex items-center gap-2 text-muted-foreground";
  const mark = "size-4 shrink-0 text-kr-primary";

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 pt-8 pb-32 sm:px-6 lg:pb-16">
      <Link href={back} className="inline-flex items-center gap-2 justify-self-start text-sm text-muted-foreground transition-colors hover:text-foreground">
        <ArrowLeftIcon className="size-4" aria-hidden="true" />Back to room selection
      </Link>
      <CheckoutSteps current={2} selectRoomHref={back} />
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h1 className="wordmark text-2xl leading-tight md:text-4xl">Complete your booking</h1>
        <p className="text-sm text-muted-foreground">Booking {booking.reference}</p>
      </div>
      <p className="rounded-media bg-kr-mint/40 p-3 text-sm">
        Held for you until {resortTimeLabel(booking.holdExpiresAt!)} (<HoldCountdown expiresAt={booking.holdExpiresAt!} /> left).
      </p>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-10">
        <aside aria-label="Your booking" className="grid gap-5 rounded-card border bg-card p-5 shadow-sm sm:p-6 lg:sticky lg:top-40 lg:order-2 lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto">
          <SummaryToggle total={total}>
            {photo ? (
              <div className="relative aspect-[16/10] overflow-hidden rounded-media bg-muted">
                <Image src={photo.url} alt={photo.alt} fill sizes="(min-width: 1024px) 22rem, 100vw" className="object-cover" />
              </div>
            ) : null}
            <div className="grid gap-2 text-sm">
              <h2 className="text-lg font-semibold">{booking.roomTypeName}</h2>
              <p className="flex items-center gap-2 font-medium"><CalendarBlankIcon weight="duotone" className={mark} aria-hidden="true" />{stayDateLabel(booking.checkIn)} → {stayDateLabel(booking.checkOut)}</p>
              <p className={line}><MoonIcon weight="duotone" className={mark} aria-hidden="true" />{plural(booking.nights, "night")}</p>
              <p className={line}><UsersIcon weight="duotone" className={mark} aria-hidden="true" />{partyLine(booking)}</p>
              <p className={line}><BedIcon weight="duotone" className={mark} aria-hidden="true" />{MEAL_PLAN_LABELS[booking.mealPlan]}</p>
              <Link href={back} className="justify-self-start font-medium text-kr-primary underline underline-offset-4">Change dates or guests</Link>
            </div>
            {breakfastOffer ? (
              <BreakfastOption bookingId={booking.id} included={booking.mealPlan === "breakfast"} extraMinor={extra} perNightMinor={perNight} nights={booking.nights} />
            ) : null}
            <PriceBreakdown booking={booking} roomOnly={breakfastOffer?.roomOnly} />
            {booking.cancellationPolicy ? <p className="text-sm text-muted-foreground">Cancellation: {booking.cancellationPolicy}</p> : null}
          </SummaryToggle>
        </aside>
        <div className="min-w-0 lg:order-1">
          <GuestDetailsForm defaults={defaults} party={partyLine(booking)} amountLabel={total} />
        </div>
      </div>

      <CheckoutTrust />

      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t bg-background px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-12px_30px_-12px_rgba(0,0,0,0.25)] lg:hidden">
        <p className="leading-tight"><span className="block text-xs text-muted-foreground">Total incl. GST</span><span className="text-lg font-semibold">{total}</span></p>
        <Button type="submit" form={GUEST_FORM_ID} size="lg">Confirm &amp; Pay</Button>
      </div>
    </div>
  );
}
