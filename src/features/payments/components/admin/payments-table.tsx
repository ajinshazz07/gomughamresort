"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { FormMessage } from "@/shared/ui/form-message";
import { Button } from "@/shared/ui/button";
import { markReviewedAction } from "@/app/admin/(panel)/payments/actions";
import { resortDateTimeLabel } from "@/shared/lib/format";
import { formatInr } from "@/shared/lib/money";
import type { PaymentView } from "@/features/payments/services/staff-payments.service";
import { PAYMENT_STATUS_TEXT, REVIEW_REASON_TEXT } from "./payment-status";

export function PaymentsTable({
  payments,
  canRefund,
  emptyText,
}: {
  payments: PaymentView[];
  canRefund: boolean;
  emptyText: string;
}) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ error?: string; message?: string }>(
    {},
  );

  return (
    <div className="grid grid-cols-1 gap-3">
      <FormMessage error={result.error} message={result.message} />
      {payments.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <div className="relative overflow-x-auto">
          <table
            aria-label="Payments"
            className="w-full min-w-[40rem] text-left text-sm"
          >
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-2 pr-3 font-medium">Booking</th>
                <th className="py-2 pr-3 font-medium">Guest</th>
                <th className="py-2 pr-3 font-medium">Amount</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 pr-3 font-medium">Started</th>
                <th className="py-2 font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => {
                const flagged =
                  p.reviewReason !== null && p.reviewedAt === null;
                const left = p.amountMinor - p.refundedMinor;
                return (
                  <tr key={p.id} className="border-t align-top">
                    <td className="py-2 pr-3">
                      <Link
                        href={`/admin/bookings/${p.reference}`}
                        className="font-medium underline underline-offset-4"
                      >
                        {p.reference}
                      </Link>
                    </td>
                    <td className="py-2 pr-3">{p.guestName ?? "—"}</td>
                    <td className="py-2 pr-3">
                      {formatInr(p.amountMinor)}
                      {p.refundedMinor > 0 ? (
                        <span className="block text-muted-foreground">
                          {formatInr(p.refundedMinor)} refunded
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2 pr-3">
                      {PAYMENT_STATUS_TEXT[p.status]}
                      {flagged ? (
                        <span className="block font-medium text-destructive">
                          {REVIEW_REASON_TEXT[p.reviewReason!]}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2 pr-3">
                      {resortDateTimeLabel(p.createdAt)}
                    </td>
                    <td className="py-2">
                      <div className="flex flex-wrap gap-2">
                        {flagged &&
                        canRefund &&
                        p.status === "paid" &&
                        left > 0 ? (
                          <Link
                            href={`/admin/bookings/${p.reference}`}
                            className="underline underline-offset-4"
                          >
                            Refund
                          </Link>
                        ) : null}
                        {flagged && canRefund ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={pending}
                            onClick={() =>
                              startTransition(async () => {
                                setResult({});
                                const r = await markReviewedAction(p.id);
                                setResult(
                                  r.ok
                                    ? { message: r.message }
                                    : { error: r.error },
                                );
                              })
                            }
                          >
                            Mark as handled
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
