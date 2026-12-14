"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/auth/form-field";
import { FormMessage } from "@/components/auth/form-message";
import { useActionForm } from "@/components/auth/use-action-form";
import type { HoldRequest } from "@/lib/bookings/schemas";
import { staffBookingSchema } from "@/lib/bookings/staff-schemas";
import { createStaffBookingAction } from "@/app/admin/(panel)/bookings/actions";

/** Guest details for the chosen offer. The stay itself comes from the search (not editable here). */
export function NewBookingForm({ stay }: { stay: HoldRequest }) {
  const { form, onSubmit, pending, error } = useActionForm(
    staffBookingSchema,
    { ...stay, source: "walk_in", guestName: "", guestEmail: "", guestPhone: "", specialRequests: "" },
    (v) => createStaffBookingAction({ ...v, ...stay }),
  );
  const { errors } = form.formState;
  const id = useId();
  return (
    <form onSubmit={onSubmit} noValidate aria-label="Guest details" className="grid max-w-lg gap-4">
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Source</legend>
        <div className="flex gap-6">
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" value="walk_in" defaultChecked className="size-4" {...form.register("source")} /> Walk-in
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" value="phone" className="size-4" {...form.register("source")} /> Phone
          </label>
        </div>
        {errors.source ? <p className="text-sm text-destructive">{errors.source.message}</p> : null}
      </fieldset>
      <FormField id={`${id}-name`} label="Full name" autoComplete="off" maxLength={100} {...form.register("guestName")} error={errors.guestName?.message} />
      <FormField id={`${id}-phone`} label="Phone" type="tel" autoComplete="off" maxLength={20} {...form.register("guestPhone")} error={errors.guestPhone?.message} />
      <FormField id={`${id}-email`} label="Email (optional)" type="email" autoComplete="off" maxLength={254} {...form.register("guestEmail")} error={errors.guestEmail?.message} />
      <div className="grid gap-2">
        <Label htmlFor={`${id}-requests`}>Special requests</Label>
        <Textarea id={`${id}-requests`} rows={2} maxLength={500} {...form.register("specialRequests")} />
        {errors.specialRequests ? <p className="text-sm text-destructive">{errors.specialRequests.message}</p> : null}
      </div>
      <FormMessage error={error} />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Creating…" : "Create booking"}
      </Button>
    </form>
  );
}
