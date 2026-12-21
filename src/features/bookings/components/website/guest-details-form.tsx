"use client";

import { useId } from "react";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { FormField } from "@/shared/ui/form-field";
import { FormMessage } from "@/shared/ui/form-message";
import { useActionForm } from "@/shared/hooks/use-action-form";
import { guestDetailsSchema, type GuestDetails } from "@/features/bookings/schemas/schemas";
import { completeBookingAction } from "@/app/(website)/book/actions";

export function GuestDetailsForm({ defaults, className = "max-w-lg" }: { defaults: GuestDetails; className?: string }) {
  const { form, onSubmit, pending, error } = useActionForm(guestDetailsSchema, defaults, (v) =>
    completeBookingAction({ ...v, bookingId: defaults.bookingId }),
  );
  const { errors } = form.formState;
  const id = useId();
  return (
    <form onSubmit={onSubmit} noValidate className={`grid gap-4 ${className}`}>
      <h2 className="text-lg font-semibold">Your details</h2>
      <FormField id={`${id}-name`} label="Full name" autoComplete="name" maxLength={100} {...form.register("guestName")} error={errors.guestName?.message} />
      <FormField id={`${id}-email`} label="Email" type="email" autoComplete="email" maxLength={254} {...form.register("guestEmail")} error={errors.guestEmail?.message} />
      <FormField id={`${id}-phone`} label="Phone" type="tel" autoComplete="tel" maxLength={20} {...form.register("guestPhone")} error={errors.guestPhone?.message} />
      <div className="grid gap-2">
        <Label htmlFor={`${id}-requests`}>Special requests</Label>
        <Textarea
          id={`${id}-requests`}
          rows={3}
          maxLength={500}
          aria-invalid={errors.specialRequests ? true : undefined}
          {...form.register("specialRequests")}
        />
        {errors.specialRequests ? <p className="text-sm text-destructive">{errors.specialRequests.message}</p> : null}
      </div>
      <FormMessage error={error} />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Saving…" : "Continue to payment"}
      </Button>
    </form>
  );
}
