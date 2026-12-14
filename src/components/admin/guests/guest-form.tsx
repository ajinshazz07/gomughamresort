"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/auth/form-field";
import { FormMessage } from "@/components/auth/form-message";
import { useActionForm } from "@/components/auth/use-action-form";
import { guestSchema, type GuestInput } from "@/lib/validation/guest";
import { updateGuestAction } from "@/app/admin/(panel)/guests/actions";

export function GuestForm({ id, defaults, canEdit }: { id: string; defaults: GuestInput; canEdit: boolean }) {
  const { form, onSubmit, pending, error, message } = useActionForm(guestSchema, defaults, (v) => updateGuestAction(id, v));
  const { errors } = form.formState;
  const fid = useId();
  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-4">
      <fieldset disabled={!canEdit} className="grid gap-4">
        <FormField id={`${fid}-name`} label="Full name" maxLength={100} autoComplete="off" {...form.register("fullName")} error={errors.fullName?.message} />
        <FormField id={`${fid}-phone`} label="Phone" type="tel" maxLength={20} autoComplete="off" {...form.register("phone")} error={errors.phone?.message} />
      </fieldset>
      <FormMessage error={error} message={message} />
      {canEdit ? (
        <Button type="submit" disabled={pending} className="justify-self-start">{pending ? "Saving…" : "Save guest"}</Button>
      ) : null}
    </form>
  );
}
