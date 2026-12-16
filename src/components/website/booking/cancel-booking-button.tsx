"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/auth/form-message";
import { cancelMyBookingAction } from "@/app/(website)/my-bookings/actions";

export function CancelBookingButton({ bookingId, reference }: { bookingId: string; reference: string }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ error?: string; message?: string }>({});
  return (
    <div className="grid justify-items-start gap-3">
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() => {
          if (!confirm(`Cancel booking ${reference}? The room is released at once.`)) return;
          startTransition(async () => {
            const r = await cancelMyBookingAction(bookingId);
            setResult(r.ok ? { message: r.message } : { error: r.error });
          });
        }}
      >
        {pending ? "Cancelling…" : "Cancel booking"}
      </Button>
      <FormMessage error={result.error} message={result.message} />
    </div>
  );
}
