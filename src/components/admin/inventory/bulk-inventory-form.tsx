"use client";

import { useId } from "react";
import { Controller, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormField } from "@/components/auth/form-field";
import { FormMessage } from "@/components/auth/form-message";
import { useActionForm } from "@/components/auth/use-action-form";
import { dayCount, WeekdayPicker } from "@/components/admin/rates/weekday-picker";
import { expandDates } from "@/lib/rooms/date-range";
import { bulkInventorySchema } from "@/lib/rooms/schemas";
import { applyBulkInventoryAction } from "@/app/admin/(panel)/inventory/actions";

const selectClass = "h-8 rounded-lg border border-input bg-transparent px-2 text-sm";

// The form picks "unchanged / use physical rooms / set a number" for the total, then sends the
// shape bulkInventorySchema expects (the server parses it again).
const formSchema = z
  .object({
    roomTypeId: z.string(),
    from: z.string(),
    to: z.string(),
    weekdays: z.array(z.number()),
    totalMode: z.enum(["unchanged", "default", "set"]),
    totalNumber: z.string(),
    outOfOrder: z.string(),
    manualAdjustment: z.string(),
  })
  .transform(({ totalMode, totalNumber, outOfOrder, manualAdjustment, ...rest }, ctx) => {
    const r = bulkInventorySchema.safeParse({
      ...rest,
      totalRooms: totalMode === "unchanged" ? undefined : totalMode === "default" ? "default" : totalNumber === "" ? Number.NaN : totalNumber,
      outOfOrder: outOfOrder === "" ? undefined : outOfOrder,
      manualAdjustment: manualAdjustment === "" ? undefined : manualAdjustment,
    });
    if (r.success) return r.data;
    for (const issue of r.error.issues) {
      ctx.addIssue({ code: "custom", message: issue.message, path: issue.path[0] === "totalRooms" && totalMode === "set" ? ["totalNumber"] : issue.path });
    }
    return z.NEVER;
  });

export function BulkInventoryForm({ roomTypeId, from, to }: { roomTypeId: string; from: string; to: string }) {
  const { form, onSubmit, pending, error, message } = useActionForm(
    formSchema,
    { roomTypeId, from, to, weekdays: [1, 2, 3, 4, 5, 6, 7], totalMode: "unchanged", totalNumber: "", outOfOrder: "", manualAdjustment: "" },
    applyBulkInventoryAction,
  );
  const { errors } = form.formState;
  const id = useId();
  const [wFrom, wTo, wDays, mode] = useWatch({ control: form.control, name: ["from", "to", "weekdays", "totalMode"] });
  const count = dayCount(wFrom, wTo, wDays, expandDates);
  const fieldError = (name: string) => (errors as Record<string, { message?: string } | undefined>)[name]?.message;

  return (
    <form aria-label="Change inventory" onSubmit={onSubmit} noValidate className="grid gap-4 rounded-xl border p-4">
      <h3 className="font-medium">Change inventory</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id={`${id}-from`} label="From" type="date" {...form.register("from")} error={fieldError("from")} />
        <FormField id={`${id}-to`} label="To" type="date" {...form.register("to")} error={fieldError("to")} />
      </div>
      <Controller
        control={form.control}
        name="weekdays"
        render={({ field }) => <WeekdayPicker value={field.value ?? []} onChange={field.onChange} error={fieldError("weekdays")} />}
      />
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-mode`}>Total rooms</Label>
          <select id={`${id}-mode`} className={selectClass} {...form.register("totalMode")}>
            <option value="unchanged">Unchanged</option>
            <option value="default">Use physical rooms</option>
            <option value="set">Set a number</option>
          </select>
          {fieldError("totalRooms") ? <p className="text-sm text-destructive">{fieldError("totalRooms")}</p> : null}
        </div>
        {mode === "set" ? (
          <FormField id={`${id}-total`} label="Number of rooms" type="number" min={0} max={999} {...form.register("totalNumber")} error={fieldError("totalNumber")} />
        ) : null}
        <FormField id={`${id}-ooo`} label="Out of order" type="number" min={0} max={999} placeholder="Unchanged" {...form.register("outOfOrder")} error={fieldError("outOfOrder")} />
        <FormField id={`${id}-adj`} label="Adjustment" type="number" min={-50} max={50} placeholder="Unchanged" {...form.register("manualAdjustment")} error={fieldError("manualAdjustment")} />
      </div>
      <p className="text-xs text-muted-foreground">
        Available = total rooms − out of order + adjustment − booked. Leave a field empty to keep it as it is.
      </p>
      <FormMessage error={error} message={message} />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Saving…" : count === null ? "Apply" : `Apply to ${count === 1 ? "1 day" : `${count} days`}`}
      </Button>
    </form>
  );
}
