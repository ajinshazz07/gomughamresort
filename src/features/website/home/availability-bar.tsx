"use client";

import { Minus, Plus } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

const subscribeNever = () => () => {};
const browserToday = () => new Date().toLocaleDateString("en-CA");
const serverToday = () => undefined;

const nightsBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const short = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

function Stepper({ label, hint, name, value, min, max, onChange }: { label: string; hint: string; name: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="px-5 py-4">
      <p className="eyebrow mb-2 text-[0.625rem] text-kr-secondary">{label} <span className="tracking-normal normal-case opacity-70">{hint}</span></p>
      <div className="flex items-center gap-4">
        <button type="button" aria-label={`Decrease ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(value - 1)} className="grid size-7 place-items-center border border-kr-charcoal/25 text-kr-charcoal disabled:opacity-30">
          <Minus className="size-3.5" aria-hidden="true" />
        </button>
        <output aria-live="polite" className="w-5 text-center font-kr-label text-base text-kr-charcoal">{value}</output>
        <button type="button" aria-label={`Increase ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(value + 1)} className="grid size-7 place-items-center border border-kr-charcoal/25 text-kr-charcoal disabled:opacity-30">
          <Plus className="size-3.5" aria-hidden="true" />
        </button>
      </div>
      <input type="hidden" name={name} value={value} />
    </div>
  );
}

/** Dates and guests, sent to /book (which checks live availability). Used in the hero and again near the end of the page. */
export function AvailabilityBar({ id, roomType, label = "Check availability", onDark = false }: { id: string; roomType?: string; label?: string; onDark?: boolean }) {
  const today = useSyncExternalStore(subscribeNever, browserToday, serverToday);
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const nights = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0;

  return (
    <form action="/book" method="get" aria-label="Suite availability search" className="mx-auto grid w-full max-w-[1160px] border border-kr-sand bg-kr-ivory text-kr-charcoal shadow-[0_24px_60px_-24px_rgba(0,0,0,0.45)] md:grid-cols-2 lg:grid-cols-[1.6fr_0.7fr_0.7fr_auto]">
      <div className="border-b border-kr-charcoal/10 px-5 py-4 md:col-span-2 lg:col-span-1 lg:border-r lg:border-b-0">
        <p className="eyebrow mb-2 text-[0.625rem] text-kr-secondary">Check-in / Check-out</p>
        <div className="flex flex-wrap items-center gap-3 font-kr-label text-sm">
          <label htmlFor={`${id}-in`} className="sr-only">Check-in date</label>
          <input id={`${id}-in`} name="checkIn" type="date" required min={today} value={checkIn} onChange={(e) => { setCheckIn(e.target.value); if (checkOut && e.target.value >= checkOut) setCheckOut(""); }} className="bg-transparent outline-none" />
          <span aria-hidden="true">—</span>
          <label htmlFor={`${id}-out`} className="sr-only">Check-out date</label>
          <input id={`${id}-out`} name="checkOut" type="date" required min={checkIn || today} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className="bg-transparent outline-none" />
        </div>
        <p className="mt-1 min-h-4 font-kr-label text-xs text-kr-charcoal/60">{nights > 0 ? `${short(checkIn)} — ${short(checkOut)} · ${nights} ${nights === 1 ? "night" : "nights"}` : ""}</p>
      </div>
      <div className="border-b border-kr-charcoal/10 md:border-r lg:border-b-0"><Stepper label="Adults" hint="18+ yrs" name="adults" value={adults} min={1} max={6} onChange={setAdults} /></div>
      <div className="border-b border-kr-charcoal/10 lg:border-r lg:border-b-0"><Stepper label="Children" hint="0–17 yrs" name="children" value={children} min={0} max={6} onChange={setChildren} /></div>
      {roomType ? <input type="hidden" name="roomType" value={roomType} /> : null}
      <button type="submit" className={`eyebrow px-10 py-6 text-kr-ivory transition-colors md:col-span-2 lg:col-span-1 lg:min-w-[15rem] ${onDark ? "bg-kr-charcoal hover:bg-kr-ink" : "bg-kr-navy hover:bg-kr-navy-deep"}`}>{label}</button>
    </form>
  );
}
