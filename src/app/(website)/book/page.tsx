import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { connection } from "next/server";
import { CalendarBlankIcon, MoonIcon, UsersIcon } from "@/shared/ui/icons";
import { Suspense } from "react";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { OfferList } from "@/features/bookings/components/website/offer-list";
import { SearchForm, type SearchValues } from "@/features/bookings/components/website/search-form";
import { UserFacingError } from "@/shared/lib/action-error";
import { addDays, daysBetween, parseIsoDate, todayInResort } from "@/shared/lib/date-range";
import { getPublicRoomTypes } from "@/features/rooms/services/public-rooms.service";
import { availabilityQuerySchema } from "@/features/rooms/schemas/schemas";
import { searchAvailability, type AvailabilityOffer } from "@/features/availability/services/availability.service";
import { TOO_MANY_SEARCHES, searchAllowed } from "@/features/availability/services/search-limit";

export const metadata: Metadata = {
  title: "Book your stay",
  description: "Check room availability and prices at Gomugham and book online.",
  alternates: { canonical: "/book" },
};

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";

const dayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const fmtDay = (iso: string) => { const t = parseIsoDate(iso); return t === null ? iso : dayFmt.format(new Date(t)); };

function Problem({ text }: { text: string }) {
  return (
    <Alert variant="destructive" role="alert">
      <AlertDescription>{text}</AlertDescription>
    </Alert>
  );
}

async function Search({ searchParams }: { searchParams: PageProps<"/book">["searchParams"] }) {
  const sp = await searchParams;
  await connection(); // "today" is read per request, never at build time
  const today = todayInResort();
  const checkIn = one(sp.checkIn) || addDays(today, 1);
  const roomType = /^[a-z0-9-]{1,80}$/.test(one(sp.roomType)) ? one(sp.roomType) : undefined;
  const values: SearchValues = {
    checkIn,
    checkOut: one(sp.checkOut) || (/^\d{4}-\d{2}-\d{2}$/.test(checkIn) ? addDays(checkIn, 2) : ""),
    adults: one(sp.adults) || "2",
    children: one(sp.children) || "0",
    rooms: one(sp.rooms) || "1",
    roomType,
  };

  let problem: string | null = null;
  let offers: AvailabilityOffer[] = [];
  const query = availabilityQuerySchema.safeParse(values);
  if (!query.success) {
    problem = query.error.issues[0]?.message ?? "Check the search details.";
  } else {
    // The rate-limit check and the search are independent database calls: run them together so the page waits
    // for one round trip, not two. A search over the limit is thrown away, never shown.
    const [allowed, found] = await Promise.all([
      searchAllowed(await headers()),
      searchAvailability(query.data).then(
        (list) => ({ list }),
        (failure: unknown) => ({ failure }),
      ),
    ]);
    if (!allowed) {
      problem = TOO_MANY_SEARCHES;
    } else if ("failure" in found) {
      if (!(found.failure instanceof UserFacingError)) throw found.failure;
      problem = found.failure.message;
    } else {
      offers = found.list;
    }
  }
  const rooms = await getPublicRoomTypes();
  const shown = roomType ? offers.filter((o) => o.roomTypeSlug === roomType) : offers;

  return (
    <div className="grid gap-6">
      {query.success ? (
        <div className="grid gap-3 rounded-card bg-kr-lilac/40 p-4 sm:p-5">
          <p className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm sm:text-base">
            <span className="inline-flex items-center gap-2 font-medium"><CalendarBlankIcon className="size-4 text-kr-primary" aria-hidden="true" />{fmtDay(query.data.checkIn)} → {fmtDay(query.data.checkOut)}</span>
            <span className="inline-flex items-center gap-2"><MoonIcon className="size-4 text-kr-primary" aria-hidden="true" />{daysBetween(query.data.checkIn, query.data.checkOut)} nights</span>
            <span className="inline-flex items-center gap-2"><UsersIcon className="size-4 text-kr-primary" aria-hidden="true" />{query.data.adults} adults{query.data.children ? `, ${query.data.children} ${query.data.children === 1 ? "child" : "children"}` : ""} · {query.data.rooms} {query.data.rooms === 1 ? "room" : "rooms"}</span>
          </p>
          <details className="group" open={!!problem}>
            <summary className="w-fit cursor-pointer text-sm font-medium text-kr-primary underline underline-offset-4">Change dates or guests</summary>
            <div className="mt-3"><SearchForm values={values} minDate={today} /></div>
          </details>
        </div>
      ) : (
        <SearchForm values={values} minDate={today} />
      )}
      {problem ? <Problem text={problem} /> : null}
      {!problem && query.success ? (
        shown.length ? (
          <OfferList offers={shown} query={query.data} roomType={roomType} rooms={rooms} />
        ) : (
          <p className="rounded-card border p-6 text-center text-muted-foreground">
            No rooms are free for these dates and guests. Try other dates or fewer guests.
          </p>
        )
      ) : null}
      {roomType && query.success ? (
        <Link
          href={`/book?${new URLSearchParams({ ...query.data, adults: String(query.data.adults), children: String(query.data.children), rooms: String(query.data.rooms) })}`}
          className="justify-self-start text-sm underline underline-offset-4"
        >
          Show all rooms
        </Link>
      ) : null}
    </div>
  );
}

export default function BookPage(props: PageProps<"/book">) {
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6 px-6 py-10 md:py-12">
      <h1 className="wordmark text-2xl leading-tight md:text-4xl">Book your stay</h1>
      <Suspense fallback={<div className="min-h-[70vh]" aria-busy="true"><p className="text-sm text-muted-foreground" role="status">Finding rooms…</p></div>}>
        <Search searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
