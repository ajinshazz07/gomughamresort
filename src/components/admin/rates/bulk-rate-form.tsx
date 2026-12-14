"use client";

import { useId, useState, useTransition } from "react";
import { Controller, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormField } from "@/components/auth/form-field";
import { FormMessage } from "@/components/auth/form-message";
import { useActionForm } from "@/components/auth/use-action-form";
import { expandDates } from "@/lib/rooms/date-range";
import { bulkRateSchema } from "@/lib/rooms/schemas";
import { applyBulkRatesAction, clearRatesAction } from "@/app/admin/(panel)/rates/actions";
import { dayCount, WeekdayPicker } from "./weekday-picker";

const selectClass = "h-8 rounded-lg border border-input bg-transparent px-2 text-sm";
const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);

export function BulkRateForm({ ratePlanId, from, to }: { ratePlanId: string; from: string; to: string }) {
  const { form, onSubmit, pending, error, message } = useActionForm(
    bulkRateSchema,
    { ratePlanId, from, to, weekdays: [1, 2, 3, 4, 5, 6, 7], price: "", minStay: "", closedToArrival: "unchanged", stopSell: "unchanged" },
    applyBulkRatesAction,
  );
  const [removing, startRemove] = useTransition();
  const [removeNote, setRemoveNote] = useState<{ ok: boolean; text: string } | null>(null);
  const { errors } = form.formState;
  const id = useId();
  const [wFrom, wTo, wDays] = useWatch({ control: form.control, name: ["from", "to", "weekdays"] });
  const count = dayCount(wFrom, wTo, wDays, expandDates);

  function remove() {
    const v = form.getValues();
    setRemoveNote(null);
    if (count === null) {
      setRemoveNote({ ok: false, text: "Choose valid dates and at least one weekday." });
      return;
    }
    if (!window.confirm(`Remove the rates for ${days(count)}? Those days can't be booked until they have a price again.`)) return;
    startRemove(async () => {
      try {
        const r = await clearRatesAction(ratePlanId, v.from, v.to, v.weekdays);
        setRemoveNote(r.ok ? { ok: true, text: r.message ?? "Removed." } : { ok: false, text: r.error });
      } catch {
        setRemoveNote({ ok: false, text: "Something went wrong. Please try again." });
      }
    });
  }

  return (
    <form aria-label="Change rates" onSubmit={onSubmit} noValidate className="grid gap-4 rounded-xl border p-4">
      <h3 className="font-medium">Change rates</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id={`${id}-from`} label="From" type="date" {...form.register("from")} error={errors.from?.message} />
        <FormField id={`${id}-to`} label="To" type="date" {...form.register("to")} error={errors.to?.message} />
      </div>
      <Controller
        control={form.control}
        name="weekdays"
        render={({ field }) => <WeekdayPicker value={field.value ?? []} onChange={field.onChange} error={errors.weekdays?.message} />}
      />
      <div className="grid gap-3 sm:grid-cols-4">
        <FormField id={`${id}-price`} label="Price (₹)" inputMode="decimal" placeholder="Unchanged" {...form.register("price")} error={errors.price?.message} />
        <FormField id={`${id}-min`} label="Min stay (nights)" type="number" min={1} max={30} placeholder="Unchanged" {...form.register("minStay")} error={errors.minStay?.message} />
        <div className="grid gap-2">
          <Label htmlFor={`${id}-cta`}>Closed to arrival</Label>
          <select id={`${id}-cta`} className={selectClass} {...form.register("closedToArrival")}>
            <option value="unchanged">Unchanged</option>
            <option value="yes">Yes (no check-ins)</option>
            <option value="no">No</option>
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-stop`}>Stop sell</Label>
          <select id={`${id}-stop`} className={selectClass} {...form.register("stopSell")}>
            <option value="unchanged">Unchanged</option>
            <option value="yes">Yes (closed)</option>
            <option value="no">No (open)</option>
          </select>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Prices are per room per night, before GST. Leave a field empty to keep it as it is.</p>
      <FormMessage error={error} message={message} />
      {removeNote ? (
        <p role={removeNote.ok ? "status" : "alert"} className={`text-sm ${removeNote.ok ? "" : "text-destructive"}`}>{removeNote.text}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending || removing}>{pending ? "Saving…" : count === null ? "Apply" : `Apply to ${days(count)}`}</Button>
        <Button type="button" variant="outline" disabled={pending || removing} onClick={remove}>Remove rates</Button>
      </div>
    </form>
  );
}
