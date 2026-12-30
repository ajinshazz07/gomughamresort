import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/shared/ui/button";
import { PaymentsTable } from "@/features/payments/components/admin/payments-table";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { cn } from "@/shared/lib/utils";
import { requirePagePermission } from "@/features/auth/services/session";
import { listPayments, PAYMENTS_PER_PAGE } from "@/features/payments/services/staff-payments.service";

export const metadata: Metadata = { title: "Payments" };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");

async function Payments({ searchParams }: { searchParams: PageProps<"/admin/payments">["searchParams"] }) {
  const user = await requirePagePermission("payments.view");
  const sp = await searchParams;
  const attention = one(sp.view) === "attention";
  const page = Math.max(1, Number(one(sp.page) || 1) || 1);
  const { payments, total, attentionCount } = await listPayments({ attention, page });
  const pages = Math.max(1, Math.ceil(total / PAYMENTS_PER_PAGE));
  const href = (p: number) => `/admin/payments?${new URLSearchParams({ ...(attention ? { view: "attention" } : {}), page: String(p) })}`;
  const tab = (active: boolean) => cn(buttonVariants({ variant: active ? "default" : "outline", size: "sm" }));

  return (
    <div className="grid grid-cols-1 gap-6">
      <h2 className="text-lg font-semibold">Payments</h2>
      <nav aria-label="Payment lists" className="flex flex-wrap gap-2">
        <Link href="/admin/payments" aria-current={!attention ? "page" : undefined} className={tab(!attention)}>All</Link>
        <Link href="/admin/payments?view=attention" aria-current={attention ? "page" : undefined} className={tab(attention)}>
          Needs attention ({attentionCount})
        </Link>
      </nav>
      {/* Always mounted: its message stays when "Mark as handled" removes the last row. */}
      <PaymentsTable
        payments={payments}
        canRefund={hasPermission(user.permissions, "refunds.create")}
        emptyText={attention ? "Nothing needs attention." : "No payments yet."}
      />
      {pages > 1 ? (
        <nav aria-label="Pages" className="flex items-center gap-3 text-sm">
          {page > 1 ? <Link href={href(page - 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>Previous</Link> : null}
          <span>Page {page} of {pages}</span>
          {page < pages ? <Link href={href(page + 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>Next</Link> : null}
        </nav>
      ) : null}
    </div>
  );
}

export default function PaymentsPage(props: PageProps<"/admin/payments">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading payments…</p>}>
      <Payments searchParams={props.searchParams} />
    </Suspense>
  );
}
