import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { buttonVariants } from "@/shared/ui/button";
import { NewBookingForm } from "@/features/bookings/components/admin/new-booking-form";
import { SearchForm } from "@/features/bookings/components/website/search-form";
import { UserFacingError } from "@/shared/lib/action-error";
import { partyLine, plural, stayDateLabel } from "@/shared/lib/format";
import { MEAL_PLAN_LABELS } from "@/features/rooms/lib/meal-plans";
import { formatInr } from "@/shared/lib/money";
import { addDays, todayInResort } from "@/shared/lib/date-range";
import { availabilityQuerySchema } from "@/features/rooms/schemas/schemas";
import { requirePagePermission } from "@/features/auth/services/session";
import { searchAvailability, type AvailabilityOffer } from "@/features/availability/services/availability.service";

export const metadata: Metadata = { title: "New booking" };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function NewBooking({ searchParams }: { searchParams: PageProps<"/admin/bookings/new">["searchParams"] }) {
  await requirePagePermission("bookings.create");
  const sp = await searchParams;
  await connection();
  const today = todayInResort();
  const values = {
    checkIn: one(sp.checkIn) || today,
    checkOut: one(sp.checkOut) || addDays(today, 1),
    adults: one(sp.adults) || "2",
    children: one(sp.children) || "0",
    rooms: one(sp.rooms) || "1",
  };
  const query = availabilityQuerySchema.safeParse(values);
  let problem: string | null = query.success ? null : (query.error.issues[0]?.message ?? "Check the search details.");
  let offers: AvailabilityOffer[] = [];
  if (query.success) {
    try {
      offers = await searchAvailability(query.data); // staff only: no public rate limit
    } catch (e) {
      if (!(e instanceof UserFacingError)) throw e;
      problem = e.message;
    }
  }
  const ratePlanId = UUID.test(one(sp.ratePlanId)) ? one(sp.ratePlanId) : null;
  const chosen = offers.find((o) => o.ratePlanId === ratePlanId) ?? null;
  const base = query.success
    ? { checkIn: query.data.checkIn, checkOut: query.data.checkOut, adults: String(query.data.adults), children: String(query.data.children), rooms: String(query.data.rooms) }
    : values;

  return (
    <div className="grid gap-6">
      <SearchForm values={values} minDate={today} action="/admin/bookings/new" />
      {problem ? (
        <Alert variant="destructive" role="alert"><AlertDescription>{problem}</AlertDescription></Alert>
      ) : null}
      {query.success && ratePlanId ? (
        <section className="grid gap-4 rounded-xl border p-4">
          {chosen ? (
            <p>
              <span className="font-medium">{chosen.roomTypeName}, {chosen.ratePlanName}</span>{" "}
              <span className="text-muted-foreground">({MEAL_PLAN_LABELS[chosen.mealPlan]})</span> · {stayDateLabel(query.data.checkIn)} → {stayDateLabel(query.data.checkOut)}, {plural(chosen.nights, "night")} · {partyLine(query.data)} · {formatInr(chosen.totalMinor)} incl. GST
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">That room is not free for this search any more; the database checks again when you create the booking.</p>
          )}
          <NewBookingForm stay={{ ...query.data, ratePlanId }} />
        </section>
      ) : null}
      {query.success && !ratePlanId ? (
        offers.length ? (
          <div className="relative overflow-x-auto rounded-xl border">
            <table aria-label="Available rooms" className="w-full min-w-[40rem] text-left text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th scope="col" className="p-3">Room type</th>
                  <th scope="col" className="p-3">Plan</th>
                  <th scope="col" className="p-3">Left</th>
                  <th scope="col" className="p-3 text-right">Total</th>
                  <th scope="col" className="p-3"><span className="sr-only">Choose</span></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {offers.map((o) => (
                  <tr key={o.ratePlanId}>
                    <td className="p-3 font-medium">{o.roomTypeName}</td>
                    <td className="p-3">{o.ratePlanName} <span className="text-muted-foreground">({MEAL_PLAN_LABELS[o.mealPlan]})</span></td>
                    <td className="p-3">{o.roomsLeft}</td>
                    <td className="p-3 text-right">{formatInr(o.totalMinor)}</td>
                    <td className="p-3 text-right">
                      <Link href={`/admin/bookings/new?${new URLSearchParams({ ...base, ratePlanId: o.ratePlanId })}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
                        Choose
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No rooms are free for these dates and guests.</p>
        )
      ) : null}
    </div>
  );
}

export default function NewBookingPage(props: PageProps<"/admin/bookings/new">) {
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">New booking</h2>
        <Link href="/admin/bookings" className="text-sm underline underline-offset-4">← Bookings</Link>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <NewBooking searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
