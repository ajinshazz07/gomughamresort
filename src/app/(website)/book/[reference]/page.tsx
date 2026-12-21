import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CheckoutView } from "@/features/bookings/components/website/checkout-view";
import { getPublicRoomTypes } from "@/features/rooms/services/public-rooms.service";
import { createClient } from "@/server/supabase/server";
import type { Db } from "@/server/supabase/request";
import { requireCustomer } from "@/features/auth/services/session";
import { getBooking, quoteHoldPlans } from "@/features/bookings/services/bookings.service";

// Who is asking decides between the booking and a 404, so there is no shell worth showing first.
export const instant = false;

export const metadata: Metadata = { title: "Your booking", robots: { index: false } };

export default async function HeldBookingPage({ params }: PageProps<"/book/[reference]">) {
  const { reference } = await params;
  const user = await requireCustomer(`/book/${encodeURIComponent(reference)}`);
  const db = (await createClient()) as unknown as Db;
  const booking = await getBooking(db, reference, { ownerId: user.id });
  if (!booking) notFound();

  const open = booking.holdOpen;
  if (booking.status !== "hold" && booking.status !== "expired") redirect(`/my-bookings/${booking.reference}`);

  const again = new URLSearchParams({
    checkIn: booking.checkIn, checkOut: booking.checkOut,
    adults: String(booking.adults), children: String(booking.children), rooms: String(booking.rooms),
  });

  if (!open) {
    return (
      <div className="mx-auto grid w-full max-w-3xl gap-6 px-6 py-12">
        <h1 className="wordmark text-2xl leading-tight md:text-4xl">Booking {booking.reference}</h1>
        <p role="alert" className="rounded-card border border-destructive/40 p-4">This booking has expired. Please search again.</p>
        <Link href={`/book?${again}`} className="justify-self-start underline underline-offset-4">Search again</Link>
      </div>
    );
  }

  const { data: profile } = await db.from("profiles").select("full_name, phone").eq("id", user.id).single();
  const [rooms, quotes] = await Promise.all([getPublicRoomTypes(), quoteHoldPlans(db, booking.id)]);
  return (
    <CheckoutView
      booking={booking}
      room={rooms.find((r) => r.id === booking.roomTypeId)}
      quotes={quotes}
      defaults={{
        bookingId: booking.id,
        guestName: profile?.full_name ?? user.fullName ?? "",
        guestEmail: user.email,
        guestPhone: profile?.phone ?? "",
        specialRequests: "",
      }}
    />
  );
}
