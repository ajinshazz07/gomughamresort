import type { Metadata } from "next";
import Image from "next/image";
import { SearchLink } from "@/features/website/components/search-link";
import { io } from "next/cache";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TOO_MANY_SEARCHES, searchAllowed } from "@/features/availability/services/search-limit";
import { searchAvailability } from "@/features/availability/services/availability.service";
import { BookButton } from "@/features/bookings/components/website/book-button";
import { CheckoutSteps } from "@/features/bookings/components/website/checkout-steps";
import { CheckoutTrust } from "@/features/bookings/components/website/checkout-trust";
import { SearchForm } from "@/features/bookings/components/website/search-form";
import { perNightMinor, pickRoomOnlyOffer } from "@/features/bookings/lib/room-only";
import { guestsLine } from "@/features/rooms/components/website/room-card-list";
import { roomFallbackImage } from "@/features/rooms/lib/room-visuals";
import { availabilityQuerySchema, type AvailabilityQuery } from "@/features/rooms/schemas/schemas";
import { getPublicRoomType } from "@/features/rooms/services/public-rooms.service";
import { UserFacingError } from "@/shared/lib/action-error";
import { todayInResort } from "@/shared/lib/date-range";
import { plural, stayDateLabel } from "@/shared/lib/format";
import { formatInr } from "@/shared/lib/money";
import { ArrowLeftIcon } from "@/shared/ui/icons";

export const instant = false;

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

const box = "rounded-card border p-5";

/** The live Room only price for the chosen stay. Holding the room checks availability and price again. */
async function Offer({ query, slug }: { query: AvailabilityQuery; slug: string }) {
  if (!(await searchAllowed(await headers()))) return <p role="alert" className={`${box} text-destructive`}>{TOO_MANY_SEARCHES}</p>;
  let offers;
  try {
    offers = await searchAvailability(query);
  } catch (e) {
    if (e instanceof UserFacingError) return <p role="alert" className={`${box} text-destructive`}>{e.message}</p>;
    throw e;
  }
  const offer = pickRoomOnlyOffer(offers.filter((o) => o.roomTypeSlug === slug));
  if (!offer) return <p role="status" className={box}>Not available for these dates and guests. Try other dates.</p>;
  return (
    <section aria-label="Your stay" className={`${box} grid gap-4 bg-card shadow-sm`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <p className="font-medium">{stayDateLabel(query.checkIn)} → {stayDateLabel(query.checkOut)}</p>
          <p className="text-sm text-muted-foreground">{plural(offer.nights, "night")} · {formatInr(perNightMinor(offer))} / night</p>
        </div>
        <p className="text-right leading-tight"><span className="block text-xs text-muted-foreground">Total incl. GST</span><span className="text-2xl font-semibold">{formatInr(offer.totalMinor)}</span></p>
      </div>
      <BookButton request={{ ...query, ratePlanId: offer.ratePlanId }} roomType={slug} fromRoomPage label="Continue to guest details" />
    </section>
  );
}

/** First checkout step for one room: pick dates and guests, then hold the room and go on to /book/[reference]. */
export default async function RoomCheckoutPage({ params, searchParams }: PageProps<"/book/room/[slug]">) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const room = await getPublicRoomType(slug);
  if (!room) notFound();
  await io(); // today's date and the search limit are read per request

  const one = (k: string, fallback = "") => (typeof sp[k] === "string" ? sp[k] : fallback);
  const values = { checkIn: one("checkIn"), checkOut: one("checkOut"), adults: one("adults", "2"), children: one("children", "0"), rooms: one("rooms", "1") };
  const searched = Boolean(values.checkIn && values.checkOut);
  const query = availabilityQuerySchema.safeParse(values);
  const photo = room.images[0] ?? roomFallbackImage(room.slug, room.name);

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-8 sm:px-6 md:py-12">
      <SearchLink href={`/rooms/${room.slug}`} className="inline-flex items-center gap-2 justify-self-start text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" aria-hidden="true" />Back to the room
      </SearchLink>
      <CheckoutSteps current={1} />
      <div className="flex flex-wrap items-center gap-5">
        {photo ? (
          <div className="relative aspect-[4/3] w-40 overflow-hidden rounded-media bg-muted">
            <Image src={photo.url} alt={photo.alt} fill sizes="10rem" className="object-cover" />
          </div>
        ) : null}
        <div className="grid gap-1">
          <h1 className="wordmark text-2xl leading-tight md:text-4xl">{room.name}</h1>
          <p className="text-sm text-muted-foreground">{guestsLine(room)}</p>
        </div>
      </div>
      <SearchForm values={values} minDate={todayInResort()} action={`/book/room/${room.slug}`} />
      {!searched ? (
        <p className="text-sm text-muted-foreground">Choose your dates and press Search to see the price.</p>
      ) : query.success ? (
        <Suspense key={JSON.stringify(query.data)} fallback={<p role="status" className={`${box} bg-muted motion-safe:animate-pulse`}>Checking your dates…</p>}>
          <Offer query={query.data} slug={room.slug} />
        </Suspense>
      ) : (
        <p role="alert" className={`${box} text-destructive`}>{query.error.issues[0]?.message ?? "Check the search details."}</p>
      )}
      <CheckoutTrust />
    </div>
  );
}
