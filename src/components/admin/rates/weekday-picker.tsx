"use client";

import { WEEKDAYS } from "@/shared/lib/date-range";

/** Seven checkboxes, Monday first. Values are ISO weekdays (Mon = 1 … Sun = 7). */
export function WeekdayPicker({ value, onChange, error }: { value: number[]; onChange: (v: number[]) => void; error?: string }) {
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium">Days of the week</legend>
      <div className="flex flex-wrap gap-3">
        {WEEKDAYS.map((w) => (
          <label key={w.value} className="flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              className="size-4"
              checked={value.includes(w.value)}
              onChange={(e) => onChange(e.target.checked ? [...value, w.value].sort() : value.filter((x) => x !== w.value))}
            />
            {w.label}
          </label>
        ))}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </fieldset>
  );
}

export function dayCount(from: string | undefined, to: string | undefined, weekdays: number[] | undefined, expand: (f: string, t: string, w: number[]) => string[]): number | null {
  if (!from || !to || !weekdays?.length) return null;
  try {
    return expand(from, to, weekdays).length;
  } catch {
    return null;
  }
}
