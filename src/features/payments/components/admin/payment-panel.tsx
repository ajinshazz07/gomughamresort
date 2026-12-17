"use client";

import { useState, useTransition } from "react";
import { FormMessage } from "@/shared/ui/form-message";
import { Button } from "@/shared/ui/button";
import { checkPaymentAction, checkRefundsAction, markReviewedAction } from "@/app/admin/(panel)/payments/actions";
import { resortDateTimeLabel } from "@/shared/lib/format";
import { formatInr } from "@/shared/lib/money";
import type { ActionResult } from "@/features/auth/schemas/auth";
import type { PaymentView } from "@/features/payments/services/staff-payments.service";
import { PAYMENT_STATUS_TEXT, REFUND_STATUS_TEXT, REVIEW_REASON_TEXT } from "./payment-status";
import { RefundForm } from "./refund-form";

/** A booking's payments and refunds. Refunding and "handled" need refunds.create; checking needs payments.view. */
export function PaymentPanel({ payments, canRefund }: { payments: PaymentView[]; canRefund: boolean }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ error?: string; message?: string }>({});
  const show = (r: ActionResult) => setResult(r.ok ? { message: r.message } : { error: r.error });
  const run = (work: () => Promise<ActionResult>) =>
    startTransition(async () => {
      setResult({});
      show(await work());
    });

  return (
    <section aria-labelledby="payments-heading" className="grid gap-4 rounded-xl border p-4 text-sm">
      <h3 id="payments-heading" className="font-medium">Payments</h3>
      <FormMessage error={result.error} message={result.message} />
      {payments.length === 0 ? <p className="text-muted-foreground">No online payments for this booking.</p> : null}
      {payments.map((p) => {
        const left = p.amountMinor - p.refundedMinor;
        const flagged = p.reviewReason !== null && p.reviewedAt === null;
        return (
          <div key={p.id} className="grid gap-3 border-t pt-3 first-of-type:border-t-0 first-of-type:pt-0">
            <dl className="grid gap-1 sm:grid-cols-[8rem_1fr]">
              <dt className="text-muted-foreground">Status</dt>
              <dd>{PAYMENT_STATUS_TEXT[p.status]}</dd>
              <dt className="text-muted-foreground">Amount</dt>
              <dd>{formatInr(p.amountMinor)}</dd>
              {p.method ? (<><dt className="text-muted-foreground">Method</dt><dd>{p.method}</dd></>) : null}
              <dt className="text-muted-foreground">Razorpay</dt>
              <dd className="break-all">{p.providerPaymentId ?? p.providerOrderId}</dd>
              <dt className="text-muted-foreground">Started</dt>
              <dd>{resortDateTimeLabel(p.createdAt)}</dd>
              {p.failureReason ? (<><dt className="text-muted-foreground">Last failure</dt><dd>{p.failureReason}</dd></>) : null}
            </dl>
            {flagged ? <p className="font-medium text-destructive">{REVIEW_REASON_TEXT[p.reviewReason!]}</p> : null}
            {p.refunds.length ? (
              <ul aria-label="Refunds" className="grid gap-1">
                {p.refunds.map((f) => (
                  <li key={f.id}>
                    <span className="font-medium">{formatInr(f.amountMinor)} {REFUND_STATUS_TEXT[f.status]}</span>
                    <span className="text-muted-foreground"> · {resortDateTimeLabel(f.createdAt)} · {f.reason}</span>
                    {f.failureReason ? <span className="text-destructive"> · {f.failureReason}</span> : null}
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="flex flex-wrap gap-3">
              {p.status !== "paid" ? (
                <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(() => checkPaymentAction(p.id))}>
                  Check with Razorpay
                </Button>
              ) : null}
              {p.refunds.some((f) => f.status === "pending") ? (
                <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(() => checkRefundsAction(p.id))}>
                  Check refunds with Razorpay
                </Button>
              ) : null}
              {flagged && canRefund ? (
                <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(() => markReviewedAction(p.id))}>
                  Mark as handled
                </Button>
              ) : null}
            </div>
            {canRefund && p.status === "paid" && left > 0 ? <RefundForm paymentId={p.id} leftLabel={formatInr(left)} onResult={show} /> : null}
          </div>
        );
      })}
    </section>
  );
}
