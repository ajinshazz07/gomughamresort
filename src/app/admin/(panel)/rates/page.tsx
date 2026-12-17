import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BulkRateForm } from "@/features/rates/components/admin/bulk-rate-form";
import { MonthGrid } from "@/features/rates/components/admin/month-grid";
import { AddRatePlan, SelectedPlan } from "@/features/rates/components/admin/rate-plan-panel";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { todayInResort } from "@/shared/lib/date-range";
import { formatInr } from "@/shared/lib/money";
import { requirePagePermission } from "@/features/auth/services/session";
import { getRateMonth, listRatePlans, monthRange } from "@/features/rates/services/rates.service";
import { listRoomTypes } from "@/features/rooms/services/room-types.service";

export const metadata: Metadata = { title: "Rates" };

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

async function Rates({ searchParams }: { searchParams: PageProps<"/admin/rates">["searchParams"] }) {
  const user = await requirePagePermission("rates.view");
  const canManage = hasPermission(user.permissions, "rates.manage");
  const params = await searchParams;
  const planParam = typeof params.plan === "string" ? params.plan : undefined;
  const monthParam = typeof params.month === "string" && MONTH.test(params.month) ? params.month : undefined;
  const month = monthParam ?? todayInResort().slice(0, 7);

  const [plans, roomTypes] = await Promise.all([listRatePlans(), listRoomTypes()]);
  const typeOptions = roomTypes.map((t) => ({ id: t.id, name: t.name }));
  const plan = plans.find((p) => p.id === planParam) ?? plans[0];
  const href = (p: string, m: string) => `/admin/rates?plan=${p}&month=${m}`;

  if (!plan) {
    return (
      <div className="grid gap-6">
        <p className="text-sm text-muted-foreground">No rate plans yet.{canManage ? " Add one below." : ""}</p>
        {canManage ? <AddRatePlan roomTypes={typeOptions} defaultRoomTypeId={typeOptions[0]?.id ?? ""} /> : null}
      </div>
    );
  }

  const days = await getRateMonth(plan.id, month);
  const { from, to } = monthRange(month);

  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
      <nav aria-label="Rate plans" className="grid content-start gap-1 text-sm">
        {plans.map((p) => (
          <div key={p.id} className="flex items-center gap-2">
            <Link
              href={href(p.id, month)}
              aria-current={p.id === plan.id ? "page" : undefined}
              className={`flex-1 rounded-md px-3 py-2 hover:bg-muted ${p.id === plan.id ? "bg-muted font-medium" : ""}`}
            >
              {p.roomTypeName} — {p.name}
            </Link>
            {p.active ? null : <span className="text-xs text-muted-foreground">off</span>}
          </div>
        ))}
      </nav>
      <div className="grid min-w-0 gap-6">
        <SelectedPlan key={plan.id} plan={plan} roomTypes={typeOptions} canManage={canManage} />
        <MonthGrid
          month={month}
          days={days}
          title="Rates"
          hrefFor={(m) => href(plan.id, m)}
          highlight={(d) => d.stopSell}
          renderDay={(d) =>
            d.priceMinor === null ? (
              <span className="text-muted-foreground">No rate</span>
            ) : (
              <>
                <span className="font-medium">{formatInr(d.priceMinor)}</span>
                {d.minStay > 1 ? <span>Min {d.minStay}</span> : null}
                {d.closedToArrival ? <span>CTA</span> : null}
                {d.stopSell ? <span className="font-medium text-destructive">Closed</span> : null}
              </>
            )
          }
        />
        <p className="text-xs text-muted-foreground">CTA = closed to arrival (no check-ins that day). Closed = stop sell.</p>
        {canManage ? <BulkRateForm key={`${plan.id}-${month}`} ratePlanId={plan.id} from={from} to={to} /> : null}
        {canManage ? <AddRatePlan roomTypes={typeOptions} defaultRoomTypeId={plan.roomTypeId} /> : null}
      </div>
    </div>
  );
}

export default function RatesPage(props: PageProps<"/admin/rates">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading rates…</p>}>
      <Rates searchParams={props.searchParams} />
    </Suspense>
  );
}
