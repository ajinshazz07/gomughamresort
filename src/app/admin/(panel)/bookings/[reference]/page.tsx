import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookingActions } from "@/features/bookings/components/admin/booking-actions";
import { PaymentPanel } from "@/features/payments/components/admin/payment-panel";
import { BookingSummary } from "@/features/bookings/components/website/booking-summary";
import { resortDateTimeLabel } from "@/shared/lib/format";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { requirePagePermission } from "@/features/auth/services/session";
import { getStaffBooking } from "@/features/bookings/services/staff-bookings.service";
import { paymentsForBooking } from "@/features/payments/services/staff-payments.service";

export const metadata: Metadata = { title: "Booking" };

async function BookingDetails({ params }: { params: PageProps<"/admin/bookings/[reference]">["params"] }) {
  const user = await requirePagePermission("bookings.view");
  const { reference } = await params;
  const b = await getStaffBooking(reference);
  if (!b) notFound();
  // OTA bookings are never paid through Razorpay, so they have no payment panel.
  const canViewPayments = hasPermission(user.permissions, "payments.view") && !b.otaReservationId;
  const payments = canViewPayments ? await paymentsForBooking(b.id) : [];

  const history: [string, string | null][] = [
    ["Booked at", b.createdAt],
    ["Confirmed at", b.confirmedAt],
    ["Checked in at", b.checkedInAt],
    ["Checked out at", b.checkedOutAt],
    ["Cancelled at", b.cancelledAt],
  ];

  return (
    <div className="grid gap-6">
      <Link href="/admin/bookings" className="text-sm underline underline-offset-4">← Bookings</Link>
      <div className="grid gap-1">
        <h2 className="text-lg font-semibold">Booking {b.reference}</h2>
        <p className="font-medium">
          {b.statusLabel}
          {b.overbooked ? <span className="ml-2 rounded bg-destructive/10 px-1.5 py-0.5 text-xs font-medium text-destructive">Overbooked</span> : null}
        </p>
        <p className="text-sm text-muted-foreground">Source: {b.source}</p>
        {b.otaReservationId ? (
          <p className="text-sm">
            OTA reservation {b.otaReservationId} · {b.otaPaymentModel === "pay_at_property" ? "Pay at property" : `Paid to ${b.source}`}
          </p>
        ) : null}
        {b.overbooked ? (
          <p className="text-sm text-destructive">This stay was accepted when no room was left. Move a guest or arrange a walk before arrival.</p>
        ) : null}
      </div>
      <BookingSummary booking={b} />
      <section className="grid gap-1 text-sm">
        <h3 className="font-medium">Guest</h3>
        <p>{b.guestName ?? "—"}</p>
        {b.guestEmail ? <p className="break-all">{b.guestEmail}</p> : null}
        {b.guestPhone ? <p>{b.guestPhone}</p> : null}
        {b.customerId && hasPermission(user.permissions, "guests.view") ? (
          <Link href={`/admin/guests/${b.customerId}`} className="underline underline-offset-4">Guest account</Link>
        ) : null}
        {b.specialRequests ? <p className="whitespace-pre-line">Special requests: {b.specialRequests}</p> : null}
        {b.staffNote ? <p className="whitespace-pre-line">Staff note: {b.staffNote}</p> : null}
        {b.cancelReason ? <p className="whitespace-pre-line">Cancel reason: {b.cancelReason}</p> : null}
      </section>
      <section className="grid gap-1 text-sm">
        <h3 className="font-medium">Rooms</h3>
        <p>{b.assignedRooms.length ? `Assigned: ${b.assignedRooms.map((r) => r.roomNumber).join(", ")}` : "No rooms assigned yet."}</p>
      </section>
      <section className="grid gap-1 text-sm">
        <h3 className="font-medium">History</h3>
        <dl className="grid gap-1 sm:grid-cols-[8rem_1fr]">
          {history.filter(([, at]) => at).map(([label, at]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd>{resortDateTimeLabel(at!)}</dd>
            </div>
          ))}
        </dl>
      </section>
      {canViewPayments ? <PaymentPanel payments={payments} canRefund={hasPermission(user.permissions, "refunds.create")} /> : null}
      <BookingActions
        bookingId={b.id}
        status={b.status}
        holdOpen={b.holdOpen}
        roomsCount={b.rooms}
        canUpdate={hasPermission(user.permissions, "bookings.update")}
        canCancel={hasPermission(user.permissions, "bookings.cancel")}
        assignedRoomIds={b.assignedRooms.map((r) => r.id)}
        availableRooms={b.availableRooms}
      />
    </div>
  );
}

export default function BookingPage(props: PageProps<"/admin/bookings/[reference]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading booking…</p>}>
      <BookingDetails params={props.params} />
    </Suspense>
  );
}
