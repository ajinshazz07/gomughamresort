import { headers } from "next/headers";
import { cache } from "react";
import { searchAvailability } from "@/features/availability/services/availability.service";
import { TOO_MANY_SEARCHES, searchAllowed } from "@/features/availability/services/search-limit";
import { BookButton } from "@/features/bookings/components/website/book-button";
import { pickRoomOnlyOffer } from "@/features/bookings/lib/room-only";
import { availabilityQuerySchema, type AvailabilityQuery } from "@/features/rooms/schemas/schemas";
import { UserFacingError } from "@/shared/lib/action-error";
import { plural, stayDateLabel } from "@/shared/lib/format";
import { formatInr } from "@/shared/lib/money";
import { buttonVariants } from "@/shared/ui/button";

/** The live price for one room and stay. Cached per request: the card and the phone bar share one search. */
const findOffer = cache(async (slug: string, key: string) => {
  const query = JSON.parse(key) as AvailabilityQuery;
  if (!(await searchAllowed(await headers()))) return { error: TOO_MANY_SEARCHES };
  try {
    const offers = await searchAvailability(query);
    return { offer: pickRoomOnlyOffer(offers.filter((o) => o.roomTypeSlug === slug)) };
  } catch (e) {
    if (e instanceof UserFacingError) return { error: e.message };
    throw e;
  }
});

type Props = { slug: string; values: Record<"checkIn" | "checkOut" | "adults" | "children" | "rooms", string> };

/** Price and "Book now" for the dates in the address. Holding the room checks availability and price again. */
export async function RoomPrice({ slug, values }: Props) {
  if (!values.checkIn || !values.checkOut) return null; // the card shows "Select dates"
  const query = availabilityQuerySchema.safeParse(values);
  if (!query.success) return <p role="alert" className="text-sm text-destructive">{query.error.issues[0]?.message ?? "Check the search details."}</p>;
  const { offer, error } = await findOffer(slug, JSON.stringify(query.data));
  if (error) return <p role="alert" className="text-sm text-destructive">{error}</p>;
  if (!offer) return <p role="status" className="text-sm">Not available for these dates and guests. Try other dates.</p>;
  return (
    <section aria-label="Your stay" className="grid gap-3">
      <div className="grid gap-2 rounded-card bg-kr-peach/40 p-4">
        <p className="flex items-center justify-between gap-3"><span className="text-lg font-semibold">Total</span><span className="text-2xl font-semibold">{formatInr(offer.totalMinor)}</span></p>
        <p className="text-right text-xs text-muted-foreground">includes {formatInr(offer.taxMinor)} GST, for {plural(offer.nights, "night")}</p>
        <details className="text-sm">
          <summary className="cursor-pointer text-kr-primary underline underline-offset-4">See details</summary>
          <dl className="mt-2 grid gap-1">
            <div className="flex justify-between gap-3"><dt>{stayDateLabel(query.data.checkIn)} → {stayDateLabel(query.data.checkOut)}</dt><dd>{plural(offer.nights, "night")}</dd></div>
            <div className="flex justify-between gap-3"><dt>Room price</dt><dd>{formatInr(offer.subtotalMinor)}</dd></div>
            <div className="flex justify-between gap-3"><dt>GST</dt><dd>{formatInr(offer.taxMinor)}</dd></div>
          </dl>
        </details>
      </div>
      <BookButton request={{ ...query.data, ratePlanId: offer.ratePlanId }} roomType={slug} fromRoomPage label="Book now" className="h-12 w-full justify-self-stretch text-base" />
    </section>
  );
}

/** The fixed bar on phones: the total when the stay is priced, and a jump to the card. */
export async function RoomPriceBar({ slug, values }: Props) {
  const query = availabilityQuerySchema.safeParse(values);
  const offer = query.success ? (await findOffer(slug, JSON.stringify(query.data))).offer : undefined;
  return (
    <div className="flex items-center gap-4">
      {offer ? <p className="leading-tight"><span className="block text-lg font-semibold">{formatInr(offer.totalMinor)}</span><span className="text-xs text-muted-foreground">{plural(offer.nights, "night")}, incl. GST</span></p> : null}
      <a href="#book" className={`${buttonVariants({ size: "lg" })} flex-1`}>Book now</a>
    </div>
  );
}
