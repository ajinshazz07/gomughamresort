"use client";

import { useId, useState } from "react";
import { Controller } from "react-hook-form";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { FormField } from "@/shared/ui/form-field";
import { FormMessage } from "@/shared/ui/form-message";
import { useActionForm } from "@/shared/hooks/use-action-form";
import { useHydrated } from "@/shared/hooks/use-hydrated";
import { MediaPicker, type MediaOption } from "@/features/cms/components/admin/media-picker";
import { slugify } from "@/features/cms/lib/page-meta";
import { roomTypeSchema, type RoomTypeInput } from "@/features/rooms/schemas/schemas";
import type { ActionResult } from "@/features/auth/schemas/auth";

function AmenitiesInput({ id, value, onChange, error }: { id: string; value: string[]; onChange: (v: string[]) => void; error?: string }) {
  const [text, setText] = useState(value.join(", "));
  return (
    <div className="grid gap-2 sm:col-span-2">
      <Label htmlFor={id}>Amenities</Label>
      <Input
        id={id}
        value={text}
        aria-describedby={`${id}-help`}
        aria-invalid={error ? true : undefined}
        onChange={(e) => {
          setText(e.target.value);
          onChange(e.target.value.split(","));
        }}
      />
      <p id={`${id}-help`} className="text-xs text-muted-foreground">Separate with commas, like: Sea view, AC, Wi-Fi.</p>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

export function RoomTypeForm({
  defaults,
  media,
  isNew,
  onSave,
}: {
  defaults: RoomTypeInput;
  media: MediaOption[];
  isNew: boolean;
  onSave: (values: RoomTypeInput) => Promise<ActionResult>;
}) {
  const { form, onSubmit, pending, error, message } = useActionForm(roomTypeSchema, defaults, onSave);
  const [slugEdited, setSlugEdited] = useState(!isNew);
  const { errors } = form.formState;
  const id = useId();
  // Until hydration, changes would be overwritten by the form's defaults, so the fields stay disabled.
  const hydrated = useHydrated();
  const name = form.register("name", {
    onChange: (e) => {
      if (!slugEdited) form.setValue("slug", slugify(e.target.value));
    },
  });
  const slug = form.register("slug", { onChange: () => setSlugEdited(true) });
  const amenitiesError = errors.amenities?.message ?? (Array.isArray(errors.amenities) ? errors.amenities.find(Boolean)?.message : undefined);

  return (
    <form onSubmit={onSubmit} noValidate>
      <fieldset disabled={!hydrated} className="grid max-w-3xl gap-4 sm:grid-cols-2">
      <FormField id={`${id}-name`} label="Name" maxLength={80} {...name} error={errors.name?.message} />
      <div className="grid gap-2">
        <FormField id={`${id}-slug`} label="Address" {...slug} error={errors.slug?.message} aria-describedby={`${id}-slug-help`} />
        <p id={`${id}-slug-help`} className="-mt-1 text-xs text-muted-foreground">The room page will be at /rooms/address.</p>
      </div>
      <div className="grid gap-2 sm:col-span-2">
        <Label htmlFor={`${id}-description`}>Description</Label>
        <Textarea id={`${id}-description`} rows={4} maxLength={2000} {...form.register("description")} />
        {errors.description ? <p className="text-sm text-destructive">{errors.description.message}</p> : null}
      </div>
      <div className="grid grid-cols-3 gap-3 sm:col-span-2">
        <FormField id={`${id}-adults`} label="Adults" type="number" inputMode="numeric" min={1} max={10} {...form.register("maxAdults")} error={errors.maxAdults?.message} />
        <FormField id={`${id}-children`} label="Children" type="number" inputMode="numeric" min={0} max={10} {...form.register("maxChildren")} error={errors.maxChildren?.message} />
        <FormField id={`${id}-occupancy`} label="Maximum guests" type="number" inputMode="numeric" min={1} max={12} {...form.register("maxOccupancy")} error={errors.maxOccupancy?.message} />
      </div>
      <Controller
        control={form.control}
        name="amenities"
        render={({ field }) => <AmenitiesInput id={`${id}-amenities`} value={field.value ?? []} onChange={field.onChange} error={amenitiesError} />}
      />
      <div className="sm:col-span-2">
        <Controller
          control={form.control}
          name="imageIds"
          render={({ field }) => <MediaPicker label="Photos" media={media} multiple value={field.value ?? []} onChange={field.onChange} />}
        />
      </div>
      <FormField id={`${id}-order`} label="Order on the site" type="number" inputMode="numeric" min={0} max={999} {...form.register("sortOrder")} error={errors.sortOrder?.message} />
      <label className="flex items-center gap-2 self-end text-sm">
        <input type="checkbox" className="size-4" defaultChecked={defaults.active} {...form.register("active")} />
        Show on the website
      </label>
      <div className="sm:col-span-2">
        <FormMessage error={error} message={message} />
      </div>
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Saving…" : isNew ? "Create room type" : "Save room type"}
      </Button>
      </fieldset>
    </form>
  );
}
