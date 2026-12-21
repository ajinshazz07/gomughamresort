import { ArrowDownRightIcon, ArrowUpRightIcon, BedIcon, CalendarCheckIcon, CurrencyInrIcon, UsersIcon } from "@/shared/ui/icons";
import type { Icon } from "@/shared/ui/icons";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatInr } from "@/shared/lib/money";
import { BOOKING_STATUS_LABELS } from "@/features/bookings/lib/status";
import type { BookingStatus } from "@/features/bookings/lib/status";
import type { RecentBooking, Trend } from "../../services/dashboard.service";
import { COLORS, Sparkline } from "./charts";

export function Card({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border bg-card p-5 shadow-sm ${className}`}>
      {title ? (
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">{title}</h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

function Delta({ trend }: { trend: Trend }) {
  if (!trend.previous) return <span className="text-xs text-muted-foreground">{trend.value ? "New this month" : "No activity yet"}</span>;
  const pct = Math.round(((trend.value - trend.previous) / trend.previous) * 100);
  const up = pct >= 0;
  const Icon = up ? ArrowUpRightIcon : ArrowDownRightIcon;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-medium ${up ? "text-emerald-600" : "text-rose-600"}`}>
      <Icon className="size-4" aria-hidden="true" />
      {Math.abs(pct)}% <span className="font-normal text-muted-foreground">vs last 30 days</span>
    </span>
  );
}

const ICON: Record<string, { Icon: Icon; bg: string; spark: string }> = {
  bookings: { Icon: CalendarCheckIcon, bg: COLORS.indigo, spark: COLORS.indigo },
  rooms: { Icon: BedIcon, bg: COLORS.amber, spark: COLORS.amber },
  guests: { Icon: UsersIcon, bg: COLORS.green, spark: COLORS.green },
  revenue: { Icon: CurrencyInrIcon, bg: COLORS.blue, spark: COLORS.blue },
};

export function StatCard({ kind, label, value, trend, note, href }: { kind: keyof typeof ICON; label: string; value: string; trend?: Trend; note?: ReactNode; href: string }) {
  const { Icon, bg, spark } = ICON[kind];
  return (
    <Link href={href} className="group rounded-2xl border bg-card p-5 shadow-sm transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring">
      <div className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl text-white" style={{ background: bg }}>
          <Icon className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="truncate text-2xl font-bold tracking-tight">{value}</p>
        </div>
      </div>
      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="min-w-0">{trend ? <Delta trend={trend} /> : note}</div>
        {trend ? <Sparkline values={trend.spark} color={spark} /> : null}
      </div>
    </Link>
  );
}

const STATUS_STYLE: Record<string, string> = {
  confirmed: "bg-emerald-100 text-emerald-700",
  checked_in: "bg-blue-100 text-blue-700",
  checked_out: "bg-slate-100 text-slate-600",
  pending_payment: "bg-amber-100 text-amber-700",
  cancelled: "bg-rose-100 text-rose-700",
};

const AVATAR = [COLORS.indigo, COLORS.amber, COLORS.green, COLORS.blue, COLORS.teal, COLORS.rose];

export function RecentBookings({ items }: { items: RecentBooking[] }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">No bookings yet. They will appear here as guests book.</p>;
  return (
    <ul className="divide-y">
      {items.map((b, i) => (
        <li key={b.reference}>
          <Link href={`/admin/bookings/${b.reference}`} className="flex items-center gap-3 py-3 hover:opacity-80">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold text-white" style={{ background: AVATAR[i % AVATAR.length] }}>
              {b.guest.trim()[0]?.toUpperCase() ?? "G"}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{b.guest}</span>
              <span className="block truncate text-xs text-muted-foreground">{b.roomType} · {b.reference}</span>
            </span>
            <span className="grid justify-items-end gap-1">
              <span className="text-xs text-muted-foreground">{new Date(b.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}</span>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLE[b.status] ?? "bg-muted text-muted-foreground"}`}>
                {BOOKING_STATUS_LABELS[b.status as BookingStatus] ?? b.status}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function TopRooms({ items }: { items: { name: string; count: number }[] }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">Room popularity appears once there are confirmed bookings.</p>;
  const max = Math.max(...items.map((i) => i.count), 1);
  return (
    <ol className="grid gap-4">
      {items.map((r, i) => (
        <li key={r.name} className="grid grid-cols-[1.25rem_1fr_auto] items-center gap-3 text-sm">
          <span className="font-semibold text-muted-foreground">{i + 1}</span>
          <div>
            <p className="mb-1.5 font-medium">{r.name}</p>
            <div className="h-2 rounded-full bg-muted">
              <div className="h-2 rounded-full" style={{ width: `${(r.count / max) * 100}%`, background: AVATAR[i % AVATAR.length] }} />
            </div>
          </div>
          <span className="font-semibold">{r.count}</span>
        </li>
      ))}
    </ol>
  );
}

export const money = (minor: number) => (minor >= 10_000_000 ? `₹${(minor / 10_000_000).toFixed(2)} Cr` : minor >= 10_000_00 ? `₹${(minor / 10_000_00).toFixed(2)} L` : formatInr(minor));
