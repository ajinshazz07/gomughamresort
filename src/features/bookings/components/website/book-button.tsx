"use client";

import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import type { HoldRequest } from "@/features/bookings/schemas/schemas";
import { startBookingAction } from "@/app/(website)/book/actions";

export function BookButton({ request, roomType, fromRoomPage, label = "Book", className }: { request: HoldRequest; roomType?: string; fromRoomPage?: boolean; label?: string; className?: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="grid justify-items-start gap-2">
      <Button
        type="button"
        className={className}
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const result = await startBookingAction(request, roomType, fromRoomPage);
            if (!result.ok) setError(result.error);
          })
        }
      >
        {pending ? "Holding your room…" : label}
      </Button>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
