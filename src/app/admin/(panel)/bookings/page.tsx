import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { BookingsTable } from "@/features/bookings/components/admin/bookings-table";
import { BOOKING_STATUSES, BOOKING_STATUS_LABELS } from "@/features/bookings/lib/status";
import { requirePagePermission } from "@/features/auth/services/session";
import { BOOKINGS_PER_PAGE, listBookings } from "@/features/bookings/services/staff-bookings.service";

export const metadata: Metadata = { title: "Bookings" };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");

async function Bookings({ searchParams }: { searchParams: PageProps<"/admin/bookings">["searchParams"] }) {
  const user = await requirePagePermission("bookings.view");
  const sp = await searchParams;
  const f = { status: one(sp.status), from: one(sp.from), to: one(sp.to), q: one(sp.q).slice(0, 100) };
  const page = Math.max(1, Number(one(sp.page) || 1) || 1);
  const { bookings, total } = await listBookings({ ...f, page });
  const pages = Math.max(1, Math.ceil(total / BOOKINGS_PER_PAGE));
  const set = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
  const href = (p: number) => `/admin/bookings?${new URLSearchParams({ ...set, page: String(p) })}`;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Bookings</h2>
        {user.permissions.includes("bookings.create") ? (
          <Link href="/admin/bookings/new" className={buttonVariants()}>New booking</Link>
        ) : null}
      </div>
      <form action="/admin/bookings" role="search" className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[repeat(4,minmax(0,1fr))_auto]">
        <div className="grid gap-2">
          <Label htmlFor="bookings-status">Status</Label>
          <select id="bookings-status" name="status" defaultValue={f.status} className="h-8 rounded-lg border bg-transparent px-2 text-sm">
            <option value="">Any status</option>
            {BOOKING_STATUSES.map((s) => <option key={s} value={s}>{BOOKING_STATUS_LABELS[s]}</option>)}
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="bookings-from">Arriving from</Label>
          <Input id="bookings-from" name="from" type="date" defaultValue={f.from} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="bookings-to">Arriving to</Label>
          <Input id="bookings-to" name="to" type="date" defaultValue={f.to} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="bookings-q">Search</Label>
          <Input id="bookings-q" name="q" type="search" defaultValue={f.q} placeholder="Reference, name, email, phone" maxLength={100} />
        </div>
        <button type="submit" className={buttonVariants({ variant: "outline" })}>Filter</button>
      </form>
      {bookings.length ? <BookingsTable bookings={bookings} /> : <p className="text-sm text-muted-foreground">No bookings match.</p>}
      {pages > 1 ? (
        <nav aria-label="Pages" className="flex items-center gap-3 text-sm">
          {page > 1 ? <Link href={href(page - 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>Previous</Link> : null}
          <span>Page {page} of {pages}</span>
          {page < pages ? <Link href={href(page + 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>Next</Link> : null}
        </nav>
      ) : null}
    </div>
  );
}

export default function BookingsPage(props: PageProps<"/admin/bookings">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading bookings…</p>}>
      <Bookings searchParams={props.searchParams} />
    </Suspense>
  );
}
