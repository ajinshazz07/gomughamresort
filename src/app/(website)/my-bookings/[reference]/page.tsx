import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingSummary } from "@/features/bookings/components/website/booking-summary";
import { CheckoutSteps } from "@/features/bookings/components/website/checkout-steps";
import { CancelBookingButton } from "@/features/bookings/components/website/cancel-booking-button";
import { HoldCountdown } from "@/features/bookings/components/website/hold-countdown";
import { BookingProgress } from "@/features/bookings/components/website/booking-progress";
import { getBookingSnapshot } from "@/features/bookings/services/booking-progress.service";
import { PayButton } from "@/features/bookings/components/website/pay-button";
import { resortTimeLabel } from "@/shared/lib/format";
import { formatInr } from "@/shared/lib/money";
import { createClient } from "@/server/supabase/server";
import type { Db } from "@/server/supabase/request";
import { requireCustomer } from "@/features/auth/services/session";
import { getBooking } from "@/features/bookings/services/bookings.service";
import { paymentWindowOpen } from "@/features/payments/services/payments.service";
import { getPublicSettings } from "@/features/cms/services/public-cms.service";

// Who is asking decides between the booking and a 404, so there is no shell worth showing first.
export const instant = false;

export const metadata: Metadata = { title: "Booking", robots: { index: false } };

export default async function MyBookingPage({ params, searchParams }: PageProps<"/my-bookings/[reference]">) {
  const [{ reference }, { pay }] = await Promise.all([params, searchParams]);
  const user = await requireCustomer(`/my-bookings/${encodeURIComponent(reference)}`);
  const db = (await createClient()) as unknown as Db;
  const booking = await getBooking(db, reference, { ownerId: user.id });
  if (!booking) notFound();
  const settings = await getPublicSettings();
  const stillHeld = booking.holdOpen;
  const contact = [settings.phone, settings.email].filter(Boolean).join(" or ");

  const waiting = booking.status === "pending_payment";
  const windowEnd = booking.holdExpiresAt;
  const payable = paymentWindowOpen(booking);
  const expired = booking.status === "expired" || (waiting && windowEnd !== null && !payable);

  // "Confirmed. Paid ₹…": what was paid online for this booking (own rows only, by RLS); flagged payments aside.
  let paidMinor = 0;
  if (booking.status === "confirmed") {
    const { data: paid } = await db
      .from("payments")
      .select("amount_minor")
      .eq("booking_id", booking.id)
      .eq("status", "paid")
      .is("review_reason", null);
    paidMinor = (paid ?? []).reduce((sum, p) => sum + Number(p.amount_minor), 0);
  }
  const snapshot = await getBookingSnapshot(db, booking.id);
  const statusLine = paidMinor > 0 ? `Confirmed. Paid ${formatInr(paidMinor)}.` : booking.statusLabel;

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6 px-6 py-12">
      <Link href="/my-bookings" className="text-sm underline underline-offset-4">← My bookings</Link>
      {payable ? <CheckoutSteps current={3} /> : booking.status === "confirmed" ? <CheckoutSteps current={4} /> : null}
      <div className="grid gap-1">
        <h1 className="wordmark text-2xl leading-tight md:text-4xl">Booking {booking.reference}</h1>
        <p className="font-medium">{statusLine}</p>
      </div>
      {payable ? (
        <p className="rounded-card bg-muted p-4">
          Waiting for payment until {resortTimeLabel(windowEnd!)} (<HoldCountdown expiresAt={windowEnd!} /> left).
          Pay {formatInr(booking.totalMinor)} to confirm your booking.
        </p>
      ) : waiting && windowEnd === null ? (
        <p className="rounded-card bg-muted p-4">Waiting for payment. The resort will contact you to confirm.</p>
      ) : null}
      {expired ? (
        <p role="alert" className="rounded-card border border-destructive/40 p-4">This booking has expired. Its rooms are released.</p>
      ) : null}
      {snapshot && booking.status !== "hold" ? <BookingProgress key={`${snapshot.status}-${snapshot.payment}-${snapshot.refund}`} bookingId={booking.id} initial={snapshot} /> : null}
      <PayButton bookingId={booking.id} amountLabel={formatInr(booking.totalMinor)} payable={payable} autoStart={pay === "1"} />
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
    </div>
  );
}
