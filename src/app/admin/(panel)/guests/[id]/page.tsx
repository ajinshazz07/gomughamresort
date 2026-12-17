import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GuestForm } from "@/features/customers/components/admin/guest-form";
import { formatJoined } from "@/features/customers/components/admin/format";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { requirePagePermission } from "@/features/auth/services/session";
import { getGuest } from "@/features/customers/services/guests.service";
import { listGuestBookings } from "@/features/bookings/services/staff-bookings.service";
import { stayDateLabel } from "@/shared/lib/format";

export const metadata: Metadata = { title: "Guest" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function GuestDetails({ params }: { params: PageProps<"/admin/guests/[id]">["params"] }) {
  const user = await requirePagePermission("guests.view");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const guest = await getGuest(id);
  if (!guest) notFound();
  const bookings = hasPermission(user.permissions, "bookings.view") ? await listGuestBookings(guest.id) : [];
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h2 className="text-lg font-semibold">{guest.fullName || "(no name)"}</h2>
        <p className="text-sm text-muted-foreground">{guest.email} · joined {formatJoined(guest.createdAt)}</p>
      </div>
      <GuestForm id={guest.id} defaults={{ fullName: guest.fullName ?? "", phone: guest.phone ?? "" }} canEdit={hasPermission(user.permissions, "guests.manage")} />
      {hasPermission(user.permissions, "bookings.view") ? (
        <section className="grid gap-2">
          <h3 className="font-medium">Bookings</h3>
          {bookings.length ? (
            <ul className="grid gap-1 text-sm">
              {bookings.map((b) => (
                <li key={b.id} className="flex flex-wrap gap-x-3">
                  <Link href={`/admin/bookings/${b.reference}`} className="font-medium hover:underline">{b.reference}</Link>
                  <span>{b.roomTypeName}</span>
                  <span className="text-muted-foreground">{stayDateLabel(b.checkIn)} → {stayDateLabel(b.checkOut)}</span>
                  <span>{b.statusLabel}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No bookings yet.</p>
          )}
        </section>
      ) : null}
    </div>
  );
}

export default function GuestPage(props: PageProps<"/admin/guests/[id]">) {
  return (
    <div className="grid gap-4">
      <Link href="/admin/guests" className="text-sm text-muted-foreground hover:underline">← All guests</Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <GuestDetails params={props.params} />
      </Suspense>
    </div>
  );
}
