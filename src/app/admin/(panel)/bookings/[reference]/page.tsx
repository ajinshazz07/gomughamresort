import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookingActions } from "@/components/admin/bookings/booking-actions";
import { PaymentPanel } from "@/components/admin/payments/payment-panel";
import { BookingSummary } from "@/components/website/booking/booking-summary";
import { resortDateTimeLabel } from "@/lib/bookings/format";
import { hasPermission } from "@/lib/permissions/permissions";
import { requirePagePermission } from "@/services/auth/session";
import { getStaffBooking } from "@/services/bookings/staff-bookings.service";
import { paymentsForBooking } from "@/services/payments/staff-payments.service";

export const metadata: Metadata = { title: "Booking" };

async function BookingDetails({ params }: { params: PageProps<"/admin/bookings/[reference]">["params"] }) {
  const user = await requirePagePermission("bookings.view");
  const { reference } = await params;
  const b = await getStaffBooking(reference);
  if (!b) notFound();
  const canViewPayments = hasPermission(user.permissions, "payments.view");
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
        <p className="font-medium">{b.statusLabel}</p>
        <p className="text-sm text-muted-foreground">Source: {b.source}</p>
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
