import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireCustomer, type CurrentUser } from "@/features/auth/services/session";
import { signOut } from "@/app/actions/sign-out";
import { Button } from "@/shared/ui/button";
import { stayDateLabel } from "@/shared/lib/format";
import { formatInr } from "@/shared/lib/money";
import { createClient } from "@/server/supabase/server";
import type { Db } from "@/server/supabase/request";
import { listOwnBookings } from "@/features/bookings/services/bookings.service";

export const metadata: Metadata = { title: "My bookings", robots: { index: false } };

function AccountBar({ user }: { user: CurrentUser }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <p className="text-sm text-muted-foreground">Signed in as {user.fullName ?? user.email}</p>
      <div className="flex items-center gap-4">
        <Link href="/account" className="text-sm underline underline-offset-4">
          My profile
        </Link>
        <form action={signOut.bind(null, "/")}>
          <Button type="submit" variant="outline">
            Sign out
          </Button>
        </form>
      </div>
    </div>
  );
}

async function Bookings() {
  const user = await requireCustomer("/my-bookings");
  const bookings = await listOwnBookings((await createClient()) as unknown as Db, user.id);
  return (
    <>
      <AccountBar user={user} />
      {bookings.length ? (
        <ul aria-label="Your bookings" className="mt-8 grid gap-3">
          {bookings.map((b) => (
            <li key={b.id} className="grid gap-1 rounded-card border p-4 sm:grid-cols-[1fr_auto] sm:items-center">
              <div className="grid gap-0.5">
                <Link href={`/my-bookings/${b.reference}`} className="font-medium underline underline-offset-4">
                  {b.reference}
                </Link>
                <span>{b.roomTypeName}</span>
                <span className="text-sm text-muted-foreground">
                  {stayDateLabel(b.checkIn)} → {stayDateLabel(b.checkOut)}
                </span>
              </div>
              <div className="grid gap-0.5 sm:text-right">
                <span className="text-sm font-medium">{b.statusLabel}</span>
                <span>{formatInr(b.totalMinor)}</span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-10 rounded-card border p-6 text-center text-muted-foreground">You have no bookings yet.</p>
      )}
      <Link href="/book" className="mt-6 inline-block text-sm underline underline-offset-4">
        Book a stay
      </Link>
    </>
  );
}

export default function MyBookingsPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-12">
      <h1 className="wordmark text-2xl leading-tight md:text-4xl">My bookings</h1>
      <div className="mt-2 min-h-9">
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading your bookings…</p>}>
          <Bookings />
        </Suspense>
      </div>
    </div>
  );
}
