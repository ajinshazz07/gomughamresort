"use client";

import { useId } from "react";
import { Controller } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/auth/form-field";
import { FormMessage } from "@/components/auth/form-message";
import { useActionForm } from "@/components/auth/use-action-form";
import { FACILITY_ICON_LABELS, FACILITY_ICON_NAMES, facilityInputSchema, type FacilityInput } from "@/lib/cms/facility-icons";
import type { ActionResult } from "@/lib/validation/auth";
import { MediaPicker, type MediaOption } from "./media-picker";

export function FacilityForm({
  defaults,
  media,
  submitLabel,
  onSave,
  onDone,
}: {
  defaults: FacilityInput;
  media: MediaOption[];
  submitLabel: string;
  onSave: (values: FacilityInput) => Promise<ActionResult>;
  onDone?: () => void;
}) {
  const { form, onSubmit, pending, error, message } = useActionForm(facilityInputSchema, defaults, async (values) => {
    const result = await onSave(values);
    if (result.ok) onDone?.();
    return result;
  });
  const { errors } = form.formState;
  const id = useId();

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
      <FormField id={`${id}-name`} label="Name" maxLength={80} {...form.register("name")} error={errors.name?.message} />
      <div className="grid gap-2">
        <Label htmlFor={`${id}-icon`}>Icon</Label>
        <select id={`${id}-icon`} {...form.register("icon")} className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm">
          {FACILITY_ICON_NAMES.map((name) => (
            <option key={name} value={name}>
              {FACILITY_ICON_LABELS[name]} ({name})
            </option>
          ))}
        </select>
        {errors.icon ? <p className="text-sm text-destructive">{errors.icon.message}</p> : null}
      </div>
      <div className="grid gap-2 sm:col-span-2">
        <Label htmlFor={`${id}-description`}>Description</Label>
        <Textarea id={`${id}-description`} rows={2} maxLength={500} {...form.register("description")} />
        {errors.description ? <p className="text-sm text-destructive">{errors.description.message}</p> : null}
      </div>
      <div className="sm:col-span-2">
        <Controller
          control={form.control}
          name="imageId"
          render={({ field }) => (
            <MediaPicker label="Photo (optional)" media={media} value={field.value ? [field.value] : []} onChange={(ids) => field.onChange(ids[0] ?? "")} />
          )}
        />
      </div>
      <div className="sm:col-span-2">
        <FormMessage error={error} message={message} />
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
        {onDone ? (
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
