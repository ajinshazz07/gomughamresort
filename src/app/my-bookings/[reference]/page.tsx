import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingSummary } from "@/components/website/booking/booking-summary";
import { CancelBookingButton } from "@/components/website/booking/cancel-booking-button";
import { createClient } from "@/lib/supabase/server";
import type { Db } from "@/lib/supabase/request";
import { requireCustomer } from "@/services/auth/session";
import { getBooking } from "@/services/bookings/bookings.service";
import { getPublicSettings } from "@/services/cms/public-cms.service";
import { keptUntil } from "@/services/notifications/templates";

// Who is asking decides between the booking and a 404, so there is no shell worth showing first.
export const instant = false;

export const metadata: Metadata = { title: "Booking", robots: { index: false } };

export default async function MyBookingPage({ params }: PageProps<"/my-bookings/[reference]">) {
  const { reference } = await params;
  const user = await requireCustomer(`/my-bookings/${encodeURIComponent(reference)}`);
  const booking = await getBooking((await createClient()) as unknown as Db, reference, { ownerId: user.id });
  if (!booking) notFound();
  const settings = await getPublicSettings();
  const stillHeld = booking.holdOpen;
  const contact = [settings.phone, settings.email].filter(Boolean).join(" or ");

  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-6 py-12">
      <Link href="/my-bookings" className="text-sm underline underline-offset-4">← My bookings</Link>
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold">Booking {booking.reference}</h1>
        <p className="font-medium">{booking.statusLabel}</p>
      </div>
      {booking.status === "pending_payment" ? (
        <p className="rounded-lg bg-muted p-4">
          Waiting for payment: online payment is coming soon.{" "}
          {booking.holdExpiresAt ? keptUntil(booking.holdExpiresAt) : "The resort will contact you to confirm."}
        </p>
      ) : null}
      {stillHeld ? (
        <Link href={`/book/${booking.reference}`} className="justify-self-start underline underline-offset-4">Finish this booking</Link>
      ) : null}
      <BookingSummary booking={booking} />
      <section className="grid gap-1 text-sm">
        <h2 className="text-base font-semibold">Guest</h2>
        {booking.guestName ? <p>{booking.guestName}</p> : null}
        {booking.guestEmail ? <p className="break-all">{booking.guestEmail}</p> : null}
        {booking.guestPhone ? <p>{booking.guestPhone}</p> : null}
        {booking.specialRequests ? <p className="whitespace-pre-line">{booking.specialRequests}</p> : null}
      </section>
      {booking.canCancel ? <CancelBookingButton bookingId={booking.id} reference={booking.reference} /> : null}
      {booking.status === "confirmed" || booking.status === "checked_in" ? (
        <p className="text-sm">To change or cancel, contact the resort{contact ? `: ${contact}` : "."}</p>
      ) : null}
    </main>
  );
}
