"use client";

import { MinusIcon, PlusIcon } from "@/shared/ui/icons";
import type { Guests } from "@/features/website/lib/search.store";

export type { Guests };

function Row({ label, hint, value, min, max, onChange }: { label: string; hint?: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-6 py-3">
      <p className="font-kr-label text-sm">{label} {hint ? <span className="text-xs text-kr-charcoal/60">{hint}</span> : null}</p>
      <div className="flex items-center gap-3">
        <button type="button" aria-label={`Decrease ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(value - 1)} className="grid size-8 place-items-center rounded-full border border-kr-charcoal/25 disabled:opacity-30">
          <MinusIcon className="size-4" aria-hidden="true" />
        </button>
        <output aria-live="polite" className="w-5 text-center font-kr-label text-base">{value}</output>
        <button type="button" aria-label={`Increase ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(value + 1)} className="grid size-8 place-items-center rounded-full border border-kr-charcoal/25 disabled:opacity-30">
          <PlusIcon className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/** Adults (1-6), children (0-6) and rooms (1-4). */
export function GuestsPopover({ adults, children, rooms, onChange }: Guests & { onChange: (next: Guests) => void }) {
  const set = (patch: Partial<Guests>) => onChange({ adults, children, rooms, ...patch });
  return (
    <div className="divide-y divide-kr-charcoal/10">
      <Row label="Adults" hint="18+ yrs" value={adults} min={1} max={6} onChange={(n) => set({ adults: n })} />
      <Row label="Children" hint="0–17 yrs" value={children} min={0} max={6} onChange={(n) => set({ children: n })} />
      <Row label="Rooms" value={rooms} min={1} max={4} onChange={(n) => set({ rooms: n })} />
    </div>
  );
}
