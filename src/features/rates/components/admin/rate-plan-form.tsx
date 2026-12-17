"use client";

import { useId } from "react";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { FormField } from "@/shared/ui/form-field";
import { FormMessage } from "@/shared/ui/form-message";
import { useActionForm } from "@/shared/hooks/use-action-form";
import { MEAL_PLAN_LABELS, MEAL_PLANS } from "@/features/rooms/lib/meal-plans";
import { ratePlanSchema, type RatePlanInput } from "@/features/rooms/schemas/schemas";
import type { ActionResult } from "@/features/auth/schemas/auth";

const selectClass = "h-8 rounded-lg border border-input bg-transparent px-2 text-sm";

export function RatePlanForm({ label, defaults, roomTypes, submitLabel, onSave, onDone, lockRoomType = false }: {
  label: string;
  defaults: RatePlanInput;
  roomTypes: { id: string; name: string }[];
  submitLabel: string;
  onSave: (v: RatePlanInput) => Promise<ActionResult>;
  onDone?: () => void;
  /** Editing: the plan's prices belong to its room type, so it is shown but cannot change. */
  lockRoomType?: boolean;
}) {
  const { form, onSubmit, pending, error, message } = useActionForm(ratePlanSchema, defaults, async (v) => {
    const r = await onSave(v);
    if (r.ok) onDone?.();
    return r;
  });
  const { errors } = form.formState;
  const id = useId();
  return (
    <form aria-label={label} onSubmit={onSubmit} noValidate className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2">
      <div className="grid gap-2">
        <Label htmlFor={`${id}-type`}>Room type</Label>
        {lockRoomType ? (
          // Not registered: the value stays the plan's own room type from the form defaults.
          <select id={`${id}-type`} className={selectClass} disabled value={defaults.roomTypeId} aria-describedby={`${id}-type-hint`}>
            {roomTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        ) : (
          <select id={`${id}-type`} className={selectClass} {...form.register("roomTypeId")}>
            <option value="">Choose…</option>
            {roomTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
        {lockRoomType ? <p id={`${id}-type-hint`} className="text-xs text-muted-foreground">A plan stays with its room type. Add a new plan for another type.</p> : null}
        {errors.roomTypeId ? <p className="text-sm text-destructive">{errors.roomTypeId.message}</p> : null}
      </div>
      <FormField id={`${id}-name`} label="Name" maxLength={60} {...form.register("name")} error={errors.name?.message} />
      <div className="grid gap-2">
        <Label htmlFor={`${id}-meal`}>Meal plan</Label>
        <select id={`${id}-meal`} className={selectClass} {...form.register("mealPlan")}>
          {MEAL_PLANS.map((m) => <option key={m} value={m}>{MEAL_PLAN_LABELS[m]}</option>)}
        </select>
      </div>
      <FormField id={`${id}-order`} label="Order" type="number" min={0} max={999} {...form.register("sortOrder")} error={errors.sortOrder?.message} />
      <div className="grid gap-2 sm:col-span-2">
        <Label htmlFor={`${id}-policy`}>Cancellation policy</Label>
        <Textarea id={`${id}-policy`} rows={2} maxLength={1000} {...form.register("cancellationPolicy")} />
        {errors.cancellationPolicy ? <p className="text-sm text-destructive">{errors.cancellationPolicy.message}</p> : null}
      </div>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" className="size-4" defaultChecked={defaults.active} {...form.register("active")} />
        Bookable (shown to guests)
      </label>
      <div className="sm:col-span-2"><FormMessage error={error} message={message} /></div>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : submitLabel}</Button>
        {onDone ? <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button> : null}
      </div>
    </form>
  );
}
