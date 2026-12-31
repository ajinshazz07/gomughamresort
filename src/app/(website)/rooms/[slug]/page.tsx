import type { Metadata } from "next";
import { SearchLink } from "@/features/website/components/search-link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RoomPrice, RoomPriceBar } from "@/features/bookings/components/website/room-booking";
import { StayCard } from "@/features/bookings/components/website/stay-card";
import { CARD_BAND } from "@/features/bookings/lib/stay-card";
import { POLICY } from "@/features/website/home/content";
import { todayInResort } from "@/shared/lib/date-range";
import { ArrowLeftIcon, UsersIcon } from "@/shared/ui/icons";
import { RoomGallery } from "@/features/rooms/components/website/room-gallery";
import { RoomTabs } from "@/features/rooms/components/website/room-tabs";
import { RoomCardList } from "@/features/rooms/components/website/room-card-list";
import { amenityIcon, roomFallbackGallery } from "@/features/rooms/lib/room-visuals";
import { guestsLine } from "@/features/rooms/components/website/room-card-list";
import { MEAL_PLAN_LABELS } from "@/features/rooms/lib/meal-plans";
import { getPublicRoomType, getPublicRoomTypes } from "@/features/rooms/services/public-rooms.service";

// The address decides between a room and a 404 (as /[slug]). Room data is cached (tag 'rooms').
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/rooms/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const room = await getPublicRoomType(slug);
  if (!room) return {};
  return {
    title: room.name,
    description: room.description.slice(0, 160) || `${room.name} at Gomugham.`,
    alternates: { canonical: `/rooms/${room.slug}` },
    openGraph: (room.images[0] ?? roomFallbackGallery(room.slug, room.name)[0]) ? { images: [room.images[0] ?? roomFallbackGallery(room.slug, room.name)[0]].map((m) => ({ url: m.url, alt: m.alt })) } : undefined,
  };
}

// Each section stops below the header and the tab row when a tab is pressed.
const section = "grid scroll-mt-[calc(var(--header-h)+3.5rem)] gap-3";
const TABS = [
  { id: "overview", label: "Overview" },
  { id: "amenities", label: "Amenities" },
  { id: "ways-to-stay", label: "Ways to stay" },
  { id: "location", label: "Location" },
  { id: "policies", label: "Policies" },
];
// The home page's "Cancellations" rule is left out: each meal plan below states its own cancellation terms.
const RULES = POLICY.rules.filter((r) => r.group !== "Reservations");

// "From 2:00 PM" → "2:00 PM", from the resort policy shown further down.
const TIME = (label: string) => POLICY.facts.find((f) => f.label === label)?.value.replace(/^(From|By) /, "") ?? "";

export default async function RoomPage({ params, searchParams }: PageProps<"/rooms/[slug]">) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const [room, all] = await Promise.all([getPublicRoomType(slug), getPublicRoomTypes()]);
  if (!room) notFound();
  await io(); // today's date and the search limit are read per request
  const photos = room.images.length ? room.images : roomFallbackGallery(room.slug, room.name);
  const others = all.filter((r) => r.slug !== room.slug);
  const one = (k: string, fallback = "") => (typeof sp[k] === "string" ? sp[k] : fallback);
  const values = { checkIn: one("checkIn"), checkOut: one("checkOut"), adults: one("adults", "2"), children: one("children", "0"), rooms: one("rooms", "1") };
  const tabs = TABS.filter((t) => (t.id !== "amenities" || room.amenities.length) && (t.id !== "ways-to-stay" || room.ratePlans.length));

  return (
    <article className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-8 px-6 py-6 pb-28 md:py-8 lg:pb-12">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <SearchLink href="/#accommodation" className="inline-flex items-center gap-2 justify-self-start text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-4" aria-hidden="true" /> Back to accommodation
        </SearchLink>
        <RoomGallery images={photos} name={room.name} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <RoomTabs tabs={tabs} />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)] lg:items-start">
          <div className="grid content-start gap-10">
            <div id="overview" className={section}>
              <h1 className="wordmark text-2xl leading-tight md:text-4xl">{room.name}</h1>
              <p className="inline-flex items-center gap-2 text-sm text-muted-foreground"><UsersIcon className="size-4" aria-hidden="true" />{guestsLine(room)}</p>
              {room.description ? <p className="whitespace-pre-line leading-relaxed">{room.description}</p> : null}
              <div className="grid gap-1 rounded-card bg-kr-mint/50 p-5">
                <h2 className="font-semibold">Who can stay</h2>
                <p>{guestsLine(room)}</p>
                <p className="text-sm text-muted-foreground">
                  At most {room.maxAdults} {room.maxAdults === 1 ? "adult" : "adults"} and {room.maxChildren} {room.maxChildren === 1 ? "child" : "children"}
                </p>
              </div>
            </div>
            {room.amenities.length ? (
              <div id="amenities" className={section}>
                <h2 className="text-lg font-semibold">What this room offers</h2>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {room.amenities.map((a) => {
                    const Icon = amenityIcon(a);
                    return <li key={a} className="flex items-center gap-3 rounded-full bg-kr-lilac/40 px-4 py-2.5"><Icon weight="duotone" className="size-5 shrink-0 text-kr-primary" aria-hidden="true" />{a}</li>;
                  })}
                </ul>
              </div>
            ) : null}
            {room.ratePlans.length ? (
              <div id="ways-to-stay" className={section}>
                <h2 className="text-lg font-semibold">Ways to stay</h2>
                <ul className="grid gap-3">
                  {room.ratePlans.map((p) => (
                    <li key={p.id} className="grid gap-0.5 rounded-card border p-4">
                      <span className="font-medium">{p.name}</span>
                      <span className="text-sm text-muted-foreground">{MEAL_PLAN_LABELS[p.mealPlan]}</span>
                      {p.cancellationPolicy ? <span className="text-sm">{p.cancellationPolicy}</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div id="location" className={section}>
              <h2 className="text-lg font-semibold">Location</h2>
              <p className="leading-relaxed">Gomugham is on the Kovalam coast in Thiruvananthapuram, Kerala, among coconut palms a 5 minute walk from the lighthouse beach.</p>
            </div>
            <div id="policies" className={section}>
              <h2 className="text-lg font-semibold">Resort policies</h2>
              <dl className="divide-y border-y text-sm">
                {POLICY.facts.map((f) => (
                  <div key={f.label} className="flex justify-between gap-4 py-3">
                    <dt className="text-muted-foreground">{f.label}</dt>
                    <dd className="text-right font-medium">{f.value}</dd>
                  </div>
                ))}
              </dl>
              <ul className="grid gap-3">
                {RULES.map((r) => (
                  <li key={r.n}><h3 className="font-medium">{r.title}</h3><p className="text-sm text-muted-foreground">{r.text}</p></li>
                ))}
              </ul>
            </div>
          </div>
          <aside id="book" aria-label="Book this room" className="scroll-mt-[calc(var(--header-h)+3.5rem)] lg:sticky lg:top-[calc(var(--header-h)+4rem)]">
            <div>
              <h2 className="sr-only">Book your stay</h2>
              <StayCard action={`/rooms/${room.slug}`} minDate={todayInResort()} checkInTime={TIME("Check-in")} checkOutTime={TIME("Check-out")}>
                <Suspense key={JSON.stringify(values)} fallback={<p role="status" className={`${CARD_BAND} text-sm text-muted-foreground`}>Checking your dates…</p>}>
                  <RoomPrice slug={room.slug} values={values} />
                </Suspense>
              </StayCard>
            </div>
          </aside>
        </div>
      </div>
      {others.length ? (
        <section className="grid gap-4 border-t pt-8">
          <h2 className="text-xl font-semibold">Other rooms</h2>
          <RoomCardList roomTypes={others} headingLevel={3} label="Other rooms" />
        </section>
      ) : null}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-card/95 p-3 backdrop-blur lg:hidden">
        <Suspense fallback={<div className="h-11" />}>
          <RoomPriceBar slug={room.slug} values={values} />
        </Suspense>
      </div>
    </article>
  );
}
