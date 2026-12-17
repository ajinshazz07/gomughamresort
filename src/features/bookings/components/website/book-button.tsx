"use client";

import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import type { HoldRequest } from "@/features/bookings/schemas/schemas";
import { startBookingAction } from "@/app/(website)/book/actions";

export function BookButton({ request, roomType }: { request: HoldRequest; roomType?: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="grid justify-items-start gap-2">
      <Button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const result = await startBookingAction(request, roomType);
            if (!result.ok) setError(result.error);
          })
        }
      >
        {pending ? "Holding your room…" : "Book"}
      </Button>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
