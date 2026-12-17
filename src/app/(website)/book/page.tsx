import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { OfferList } from "@/features/bookings/components/website/offer-list";
import { SearchForm, type SearchValues } from "@/features/bookings/components/website/search-form";
import { UserFacingError } from "@/shared/lib/action-error";
import { addDays, todayInResort } from "@/shared/lib/date-range";
import { availabilityQuerySchema } from "@/features/rooms/schemas/schemas";
import { searchAvailability, type AvailabilityOffer } from "@/features/availability/services/availability.service";
import { TOO_MANY_SEARCHES, searchAllowed } from "@/features/availability/services/search-limit";

export const metadata: Metadata = {
  title: "Book your stay",
  description: "Check room availability and prices at Gomugham and book online.",
  alternates: { canonical: "/book" },
};

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";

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
  const shown = roomType ? offers.filter((o) => o.roomTypeSlug === roomType) : offers;

  return (
    <div className="grid gap-6">
      <SearchForm values={values} minDate={today} />
      {problem ? <Problem text={problem} /> : null}
      {!problem && query.success ? (
        shown.length ? (
          <OfferList offers={shown} query={query.data} roomType={roomType} />
        ) : (
          <p className="rounded-lg border p-6 text-center text-muted-foreground">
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
    <div className="mx-auto grid w-full max-w-5xl gap-6 px-6 py-12">
      <h1 className="wordmark text-2xl leading-tight md:text-4xl">Book your stay</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Finding rooms…</p>}>
        <Search searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
