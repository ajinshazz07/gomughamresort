"use client";

import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { refundPaymentAction } from "@/app/admin/(panel)/payments/actions";
import type { ActionResult } from "@/lib/validation/auth";

/** Refund part or all of a paid payment. The amount left is a hint: the database decides. The result is shown by the
 * panel (this form disappears once nothing is left to refund). */
export function RefundForm({ paymentId, leftLabel, onResult }: { paymentId: string; leftLabel: string; onResult: (r: ActionResult) => void }) {
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");

  const submit = () =>
    startTransition(async () => {
      const r = await refundPaymentAction(paymentId, amount, reason);
      if (r.ok) {
        setAmount("");
        setReason("");
      }
      onResult(r);
    });

  return (
    <form
      className="grid max-w-md gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Label htmlFor={`${id}-amount`}>Amount to refund (₹)</Label>
      <Input
        id={`${id}-amount`}
        inputMode="decimal"
        autoComplete="off"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        aria-describedby={`${id}-left`}
      />
      <p id={`${id}-left`} className="text-sm text-muted-foreground">Up to {leftLabel} can be refunded.</p>
      <Label htmlFor={`${id}-reason`}>Reason for refund</Label>
      <Textarea id={`${id}-reason`} rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
      <Button type="submit" variant="destructive" disabled={pending} className="justify-self-start">
        {pending ? "Refunding…" : "Refund"}
      </Button>
    </form>
  );
}
