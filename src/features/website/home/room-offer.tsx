"use client";

import { CalendarBlankIcon } from "@/shared/ui/icons";
import { Suspense } from "react";
import { BookButton } from "@/features/bookings/components/website/book-button";
import { perNightMinor, pickRoomOnlyOffer } from "@/features/bookings/lib/room-only";
import { useAvailability } from "@/features/availability/hooks/use-availability";
import { type Search } from "@/features/website/lib/search-params";
import { useUrlSearch } from "@/features/website/lib/use-url-search";
import { formatInr } from "@/shared/lib/money";
import { plural } from "@/shared/lib/format";

const short = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const box = "mt-7 rounded-media bg-kr-mint/40 p-4 font-kr-label text-sm";

function Nudge() {
  return (
    <a href="#home" className={`${box} flex items-center gap-3 text-kr-charcoal/80 transition-colors hover:bg-kr-mint/60`}>
      <CalendarBlankIcon weight="duotone" className="size-5 shrink-0 text-kr-primary" aria-hidden="true" />
      Select dates to see prices
    </a>
  );
}

function Priced({ search, slug }: { search: Search; slug: string }) {
  // One request per search, shared by every room card on the page (same query key).
  const q = useAvailability(search);
  if (q.isPending) return <Checking />;
  if (q.isError) return <p role="alert" className={`${box} text-destructive`}>{q.error.message}</p>;
  const offer = pickRoomOnlyOffer(q.data.filter((o) => o.roomTypeSlug === slug));
  if (!offer) return <p className={`${box} text-kr-charcoal/80`}>Not available for these dates. Try other dates.</p>;
  return (
    <div className={`${box} grid gap-3`}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <p className="text-2xl font-semibold text-kr-charcoal">{formatInr(perNightMinor(offer))}<span className="text-xs font-normal text-kr-charcoal/65"> / night</span></p>
        {offer.roomsLeft <= 3 ? <span className="rounded-full bg-kr-lemon px-3 py-1 text-xs font-semibold text-kr-charcoal">Only {offer.roomsLeft} left</span> : null}
      </div>
      <p className="text-xs text-kr-charcoal/70">{short(search.checkIn)} → {short(search.checkOut)} · {plural(offer.nights, "night")} · {formatInr(offer.totalMinor)} incl. GST · Room only</p>
      <BookButton request={{ ...search, ratePlanId: offer.ratePlanId }} roomType={slug} />
    </div>
  );
}

function Checking() {
  return <div className={`${box} text-kr-charcoal/60`} role="status">Checking your dates…</div>;
}

function Inner({ slug }: { slug: string }) {
  const search = useUrlSearch();
  return search ? <Priced search={search} slug={slug} /> : <Nudge />;
}

/** The live Room only price and Book button for one room card; a prompt to pick dates when the visitor has not searched yet. */
export function RoomOffer({ slug }: { slug: string }) {
  return (
    <Suspense fallback={<Checking />}>
      <Inner slug={slug} />
    </Suspense>
  );
}

function SummaryInner() {
  const search = useUrlSearch();
  if (!search) return null;
  const guests = `${search.adults + search.children} ${search.adults + search.children === 1 ? "guest" : "guests"}`;
  return (
    <p className="mt-6 inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-full bg-kr-lilac/50 px-5 py-2.5 font-kr-label text-sm">
      <CalendarBlankIcon weight="duotone" className="size-4 text-kr-primary" aria-hidden="true" />
      <span className="font-medium">{short(search.checkIn)} → {short(search.checkOut)}</span>
      <span>{guests} · {plural(search.rooms, "room")}</span>
      <a href="#home" className="text-kr-primary underline underline-offset-4">Change</a>
    </p>
  );
}

/** "12 Dec → 14 Dec · 2 guests · 1 room" above the room list once dates are chosen. */
export function StaySummary() {
  return <Suspense fallback={null}><SummaryInner /></Suspense>;
}
