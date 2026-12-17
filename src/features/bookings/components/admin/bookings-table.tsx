import Link from "next/link";
import { stayDateLabel } from "@/shared/lib/format";
import { formatInr } from "@/shared/lib/money";
import type { StaffListItem } from "@/features/bookings/services/staff-bookings.service";

export function BookingsTable({ bookings }: { bookings: StaffListItem[] }) {
  return (
    <div className="relative overflow-x-auto rounded-xl border">
      <table aria-label="Bookings" className="w-full min-w-[52rem] text-left text-sm">
        <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
          <tr>
            <th scope="col" className="p-3">Reference</th>
            <th scope="col" className="p-3">Guest</th>
            <th scope="col" className="p-3">Source</th>
            <th scope="col" className="p-3">Room type</th>
            <th scope="col" className="p-3">Arrive</th>
            <th scope="col" className="p-3">Leave</th>
            <th scope="col" className="p-3">Status</th>
            <th scope="col" className="p-3 text-right">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {bookings.map((b) => (
            <tr key={b.id}>
              <td className="p-3">
                <Link href={`/admin/bookings/${b.reference}`} className="font-medium hover:underline">{b.reference}</Link>
              </td>
              <td className="p-3">{b.guestName ?? "—"}</td>
              <td className="p-3">{b.source || "—"}</td>
              <td className="p-3">{b.roomTypeName} × {b.rooms}</td>
              <td className="p-3 whitespace-nowrap">{stayDateLabel(b.checkIn)}</td>
              <td className="p-3 whitespace-nowrap">{stayDateLabel(b.checkOut)}</td>
              <td className="p-3">
                {b.statusLabel}
                {b.overbooked ? <span className="ml-2 rounded bg-destructive/10 px-1.5 py-0.5 text-xs font-medium text-destructive">Overbooked</span> : null}
              </td>
              <td className="p-3 text-right">{formatInr(b.totalMinor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
