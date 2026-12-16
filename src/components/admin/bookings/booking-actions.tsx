"use client";

import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormMessage } from "@/components/auth/form-message";
import type { BookingStatus } from "@/lib/bookings/status";
import type { ActionResult } from "@/lib/validation/auth";
import {
  assignRoomsAction, cancelBookingAction, checkInAction, checkOutAction, confirmBookingAction,
} from "@/app/admin/(panel)/bookings/actions";
import { AssignRoomsForm } from "./assign-rooms-form";

type Props = {
  bookingId: string;
  status: BookingStatus;
  holdOpen: boolean;
  roomsCount: number;
  canUpdate: boolean;
  canCancel: boolean;
  assignedRoomIds: string[];
  availableRooms: { id: string; roomNumber: string }[];
};

/** Front-desk buttons, shown by permission and status. The database re-checks both on every click. */
export function BookingActions(p: Props) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ error?: string; message?: string }>({});
  const id = useId();
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");

  const act = (work: () => Promise<ActionResult>) =>
    startTransition(async () => {
      setResult({});
      const r = await work();
      setResult(r.ok ? { message: r.message } : { error: r.error });
    });

  const canConfirm = p.canUpdate && (p.status === "pending_payment" || (p.status === "hold" && p.holdOpen));
  const canAssign = p.canUpdate && (p.status === "confirmed" || p.status === "checked_in");
  const canCancelNow = p.canCancel && (p.status === "hold" || p.status === "pending_payment" || p.status === "confirmed");

  return (
    <section aria-label="Booking actions" className="grid gap-6 rounded-xl border p-4">
      <FormMessage error={result.error} message={result.message} />
      {canConfirm ? (
        <div className="grid max-w-md gap-2">
          <Label htmlFor={`${id}-note`}>How was it paid?</Label>
          <Input
            id={`${id}-note`}
            required
            aria-describedby={`${id}-note-hint`}
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
          />
          <p id={`${id}-note-hint`} className="text-sm text-muted-foreground">For example: cash at the desk, bank transfer, UPI.</p>
          <Button type="button" disabled={pending} className="justify-self-start" onClick={() => act(() => confirmBookingAction(p.bookingId, note))}>
            Confirm (paid at property)
          </Button>
        </div>
      ) : null}
      {canAssign ? (
        <AssignRoomsForm
          roomsCount={p.roomsCount}
          rooms={p.availableRooms}
          assigned={p.assignedRoomIds}
          pending={pending}
          onAssign={(ids) => act(() => assignRoomsAction(p.bookingId, ids))}
        />
      ) : null}
      {p.canUpdate && (p.status === "confirmed" || p.status === "checked_in") ? (
        <div className="flex flex-wrap gap-3">
          {p.status === "confirmed" ? (
            <Button type="button" disabled={pending} onClick={() => act(() => checkInAction(p.bookingId))}>Check in</Button>
          ) : (
            <Button type="button" disabled={pending} onClick={() => act(() => checkOutAction(p.bookingId))}>Check out</Button>
          )}
        </div>
      ) : null}
      {canCancelNow ? (
        <div className="grid max-w-md gap-2">
          <Label htmlFor={`${id}-reason`}>Reason for cancelling</Label>
          <Textarea id={`${id}-reason`} rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          <Button
            type="button"
            variant="destructive"
            disabled={pending}
            className="justify-self-start"
            onClick={() => act(() => cancelBookingAction(p.bookingId, reason))}
          >
            Cancel booking
          </Button>
        </div>
      ) : null}
    </section>
  );
}
