import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { requirePermission } from "@/features/auth/services/session";
import { overbookedUpcomingCount } from "@/features/ota/services/staff-ota.service";
import { NAV_SECTIONS } from "@/features/admin/lib/nav";
import { RANGES, getDashboardData } from "@/features/admin/services/dashboard.service";
import { AreaChart, COLORS, Donut, Legend } from "@/features/admin/components/dashboard/charts";
import { Card, RecentBookings, StatCard, TopRooms, money } from "@/features/admin/components/dashboard/widgets";

export const metadata: Metadata = { title: "Dashboard" };

const RANGE_LABELS: Record<number, string> = { 7: "Last 7 days", 30: "Last 30 days", 90: "Last 90 days" };
const TYPE_COLORS = [COLORS.indigo, COLORS.amber, COLORS.teal, COLORS.violet, COLORS.rose, COLORS.blue];

async function ForbiddenNotice({ searchParams }: { searchParams: PageProps<"/admin/dashboard">["searchParams"] }) {
  const { error } = await searchParams;
  if (error !== "forbidden") return null;
  return (
    <Alert variant="destructive" role="alert">
      <AlertDescription>You don&apos;t have access to that section.</AlertDescription>
    </Alert>
  );
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/admin/dashboard">["searchParams"] }) {
  const user = await requirePermission("dashboard.view");
  const sp = await searchParams;
  const data = await getDashboardData(user.permissions, Number(typeof sp.range === "string" ? sp.range : 30));
  const overbooked = hasPermission(user.permissions, "ota.view") ? await overbookedUpcomingCount() : null;
  const firstName = (user.fullName ?? user.email).split(/\s|@/)[0];
  const { bookings, rooms, guests } = data;
  const quickLinks = NAV_SECTIONS.filter((s) => s.href && s.icon !== "dashboard" && hasPermission(user.permissions, s.permission));

  const occupancy = rooms
    ? [
        { label: "Occupied tonight", value: rooms.occupiedToday, color: COLORS.indigo },
        { label: "Available", value: rooms.availableToday, color: COLORS.violet },
        { label: "Out of order", value: rooms.outOfOrder, color: COLORS.lilac },
      ]
    : [];
  const pct = rooms && rooms.total ? Math.round((rooms.occupiedToday / rooms.total) * 100) : 0;
  const types = (rooms?.byType ?? []).slice(0, 6).map((t, i) => ({ label: t.name, value: t.count, color: TYPE_COLORS[i % TYPE_COLORS.length] }));

  return (
    <div className="grid gap-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Welcome back, {firstName}</h2>
        <p className="text-sm text-muted-foreground">
          {new Date(`${data.today}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}. Here is how the resort is doing.
        </p>
      </div>

      {overbooked !== null ? (
        <Link
          href="/admin/ota?view=attention"
          className={`rounded-xl border px-4 py-3 text-sm font-medium underline-offset-4 hover:underline ${overbooked > 0 ? "border-rose-200 bg-rose-50 text-rose-700" : "bg-card"}`}
        >
          Overbooked upcoming stays: {overbooked}
        </Link>
      ) : null}

      {bookings || rooms || guests ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {bookings ? <StatCard kind="bookings" label="Total bookings" value={bookings.total.toLocaleString("en-IN")} trend={bookings.trend} href="/admin/bookings" /> : null}
          {rooms ? (
            <StatCard
              kind="rooms"
              label="Total rooms"
              value={String(rooms.total)}
              href="/admin/rooms"
              note={<span className="text-xs text-muted-foreground">{rooms.availableToday} free tonight{rooms.outOfOrder ? ` · ${rooms.outOfOrder} out of order` : ""}</span>}
            />
          ) : null}
          {guests ? <StatCard kind="guests" label="Total guests" value={guests.total.toLocaleString("en-IN")} trend={guests.trend} href="/admin/guests" /> : null}
          {bookings?.revenue ? <StatCard kind="revenue" label="Total revenue" value={money(bookings.revenue.totalMinor)} trend={bookings.revenue.trend} href="/admin/payments" /> : null}
        </div>
      ) : null}

      {bookings ? (
        <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
          <Card
            title="Booking overview"
            action={
              <nav aria-label="Chart period" className="flex rounded-lg bg-muted p-0.5 text-xs font-medium">
                {RANGES.map((r) => (
                  <Link key={r} href={`/admin/dashboard?range=${r}`} aria-current={data.range === r ? "true" : undefined} className={`rounded-md px-2.5 py-1 ${data.range === r ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                    {RANGE_LABELS[r]}
                  </Link>
                ))}
              </nav>
            }
          >
            <AreaChart values={bookings.series.map((s) => s.count)} labels={bookings.series.map((s) => s.label)} unit="bookings" />
            <p className="mt-2 text-xs text-muted-foreground">Confirmed bookings made each day. Hover a point to see the day.</p>
          </Card>
          <Card title="Recent bookings" action={<Link href="/admin/bookings" className="text-sm font-medium text-primary hover:underline">View all</Link>}>
            <RecentBookings items={bookings.recent} />
          </Card>
        </div>
      ) : null}

      {rooms ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card title="Room occupancy tonight">
            <div className="flex flex-wrap items-center gap-6">
              <Donut segments={occupancy} centerTop={bookings ? `${pct}%` : `${rooms.total}`} centerBottom={bookings ? "Occupied" : "Rooms"} />
              <div className="min-w-36 flex-1"><Legend segments={occupancy} /></div>
            </div>
            {!bookings ? <p className="mt-3 text-xs text-muted-foreground">Occupancy needs booking access, so only room counts are shown.</p> : null}
          </Card>
          <Card title="Room type distribution">
            <div className="flex flex-wrap items-center gap-6">
              <Donut segments={types} centerTop={String(rooms.total)} centerBottom="Rooms" />
              <div className="min-w-36 flex-1"><Legend segments={types} /></div>
            </div>
          </Card>
          {bookings ? (
            <Card title="Top performing rooms" action={<span className="text-xs text-muted-foreground">Last 90 days</span>}>
              <TopRooms items={bookings.topRoomTypes} />
            </Card>
          ) : null}
        </div>
      ) : null}

      <Card title="Quick links">
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {quickLinks.map((s) => (
            <li key={s.label}>
              <Link href={s.href!} className="block rounded-xl border px-4 py-3 text-sm font-medium transition-colors hover:border-primary hover:bg-accent">
                {s.label}
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

export default function AdminDashboardPage({ searchParams }: PageProps<"/admin/dashboard">) {
  return (
    <div className="grid gap-4">
      <h1 className="sr-only">Dashboard</h1>
      <Suspense fallback={null}>
        <ForbiddenNotice searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
