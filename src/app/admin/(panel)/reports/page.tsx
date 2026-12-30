import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Card } from "@/features/admin/components/dashboard/widgets";
import { requirePagePermission } from "@/features/auth/services/session";
import { RevenueChart } from "@/features/reports/components/revenue-chart";
import { PERIODS, reportRange } from "@/features/reports/lib/report";
import { getReport } from "@/features/reports/services/reports.service";
import { formatInr } from "@/shared/lib/money";
import { plural, stayDateLabel } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Button, buttonVariants } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

export const metadata: Metadata = { title: "Reports" };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : undefined);
/** Whole rupees: paise are noise in a summary. */
const rupees = (minor: number) => formatInr(Math.round(minor / 100) * 100);

function Tile({ label, value, note }: { label: string; value: string; note: ReactNode }) {
  return (
    <div className="grid content-start gap-1 rounded-2xl border bg-card p-5 shadow-sm">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold tracking-tight">{value}</p>
      <p className="text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

const th = "py-2 pr-4 text-right font-medium first:text-left last:pr-0";
const td = "py-2.5 pr-4 text-right tabular-nums first:text-left last:pr-0";

async function Reports({ searchParams }: { searchParams: PageProps<"/admin/reports">["searchParams"] }) {
  await requirePagePermission("reports.view");
  const sp = await searchParams;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const range = reportRange({ period: one(sp.period), from: one(sp.from), to: one(sp.to) }, today);
  const { stays, made, money } = await getReport(range.from, range.to);
  const { total } = stays;

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="grid gap-1">
        <h2 className="text-lg font-semibold">Reports</h2>
        <p className="text-sm text-muted-foreground">{stayDateLabel(range.from)} to {stayDateLabel(range.to)}</p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <nav aria-label="Report period" className="flex flex-wrap gap-2">
          {PERIODS.map(([id, label]) => (
            <Link key={id} href={`/admin/reports?period=${id}`} aria-current={range.period === id ? "page" : undefined} className={cn(buttonVariants({ variant: range.period === id ? "default" : "outline", size: "sm" }))}>{label}</Link>
          ))}
        </nav>
        <form key={`${range.from}${range.to}`} action="/admin/reports" className="flex flex-wrap items-end gap-2">
          <div className="grid gap-1"><Label htmlFor="report-from">From</Label><Input id="report-from" name="from" type="date" required defaultValue={range.from} /></div>
          <div className="grid gap-1"><Label htmlFor="report-to">To</Label><Input id="report-to" name="to" type="date" required defaultValue={range.to} /></div>
          <Button type="submit" variant="outline">Show</Button>
        </form>
      </div>
      {range.error ? <Alert variant="destructive" role="alert"><AlertDescription>{range.error} Showing this month instead.</AlertDescription></Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Room revenue" value={rupees(total.revenueMinor)} note={`Before GST. GST on top: ${rupees(total.taxMinor)}`} />
        <Tile label="Occupancy" value={`${total.occupancyPct}%`} note={`${total.nightsSold.toLocaleString("en-IN")} of ${total.nightsAvailable.toLocaleString("en-IN")} room nights`} />
        <Tile label="Average nightly rate" value={total.nightsSold ? rupees(total.averageRateMinor) : "–"} note="Per room, before GST" />
        <Tile label="Stays" value={total.stays.toLocaleString("en-IN")} note="With at least one night in this period" />
      </div>

      <Card title="Room revenue over time">
        <RevenueChart key={`${range.from}${range.to}`} buckets={stays.buckets} />
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-medium text-primary">Show as a table</summary>
          <div className="mt-2 max-h-80 overflow-auto">
            <table className="w-full">
              <thead><tr className="border-b text-muted-foreground"><th scope="col" className={th}>Period</th><th scope="col" className={th}>Room nights</th><th scope="col" className={th}>Revenue</th></tr></thead>
              <tbody className="divide-y">{stays.buckets.map((b) => <tr key={b.label}><td className={td}>{b.label}</td><td className={td}>{b.nightsSold}</td><td className={td}>{rupees(b.revenueMinor)}</td></tr>)}</tbody>
            </table>
          </div>
        </details>
      </Card>

      <Card title="By room type">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm">
            <thead><tr className="border-b text-muted-foreground">{["Room type", "Stays", "Room nights", "Occupancy", "Average rate", "Revenue"].map((h) => <th key={h} scope="col" className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y">
              {stays.byRoomType.map((t) => (
                <tr key={t.name}>
                  <th scope="row" className={`${td} font-medium`}>{t.name}</th>
                  <td className={td}>{t.stays}</td>
                  <td className={td}>{t.nightsSold}</td>
                  <td className={td}>{t.nightsAvailable ? `${t.occupancyPct}%` : "–"}</td>
                  <td className={td}>{t.nightsSold ? rupees(t.averageRateMinor) : "–"}</td>
                  <td className={td}>{rupees(t.revenueMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Tile label="Bookings made in this period" value={(made.confirmed + made.cancelled).toLocaleString("en-IN")} note={`${plural(made.cancelled, "booking")} later cancelled. The stay itself can be on any date.`} />
        {money ? <Tile label="Online payments, after refunds" value={rupees(money.receivedMinor - money.refundedMinor)} note={`${rupees(money.receivedMinor)} received, ${rupees(money.refundedMinor)} refunded, GST included`} /> : null}
      </div>

      <p className="text-xs text-muted-foreground">
        Revenue and occupancy count confirmed, checked-in and checked-out stays by the night stayed, upcoming nights included. Cancelled and unpaid bookings are left out.
        Occupancy uses the number of rooms you have today. Money paid at the resort is not in the online payments.
      </p>
    </div>
  );
}

export default function ReportsPage(props: PageProps<"/admin/reports">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading reports…</p>}>
      <Reports searchParams={props.searchParams} />
    </Suspense>
  );
}
