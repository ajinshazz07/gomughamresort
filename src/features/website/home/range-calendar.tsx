"use client";

import { CaretLeftIcon, CaretRightIcon } from "@/shared/ui/icons";
import { useState } from "react";
import { monthGrid, pickDate, type DateRange } from "@/features/website/lib/date-range-pick";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const monthName = (y: number, m: number) => new Date(Date.UTC(y, m, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const fullDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function Month({ year, month, range, min, onPick }: { year: number; month: number; range: DateRange; min: string; onPick: (day: string) => void }) {
  return (
    <div className="w-64">
      <p className="mb-3 text-center font-kr-label text-sm font-semibold">{monthName(year, month)}</p>
      <div className="grid grid-cols-7 gap-y-1 text-center font-kr-label text-xs">
        {WEEKDAYS.map((w) => <span key={w} className="pb-1 text-kr-charcoal/50">{w}</span>)}
        {monthGrid(year, month).map((day, i) => {
          if (!day) return <span key={`pad-${i}`} />;
          const isEdge = day === range.checkIn || day === range.checkOut;
          const inside = range.checkIn && range.checkOut && day > range.checkIn && day < range.checkOut;
          return (
            <button
              key={day}
              type="button"
              aria-label={fullDate(day)}
              aria-pressed={isEdge}
              disabled={day < min}
              onClick={() => onPick(day)}
              className={`mx-auto grid size-9 place-items-center rounded-full transition-colors disabled:opacity-30 ${isEdge ? "bg-kr-navy text-kr-ivory" : inside ? "bg-kr-sand/60" : "hover:bg-kr-sand/50"}`}
            >
              {Number(day.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Two months side by side (one with `months={1}`, for narrow panels). Past days (before `min`) are disabled. */
export function RangeCalendar({ checkIn, checkOut, min, onChange, months = 2 }: { checkIn: string; checkOut: string; min: string; onChange: (r: DateRange) => void; months?: 1 | 2 }) {
  const start = checkIn || min || new Date().toLocaleDateString("en-CA");
  const [view, setView] = useState({ y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)) - 1 });
  const shift = (by: number) => setView(({ y, m }) => { const t = y * 12 + m + by; return { y: Math.floor(t / 12), m: t % 12 }; });
  const next = view.m === 11 ? { y: view.y + 1, m: 0 } : { y: view.y, m: view.m + 1 };
  const atMin = min ? view.y * 12 + view.m <= Number(min.slice(0, 4)) * 12 + Number(min.slice(5, 7)) - 1 : false;
  const range = { checkIn, checkOut };
  const pick = (day: string) => onChange(pickDate(range, day));

  return (
    <div className="relative flex flex-col gap-6 sm:flex-row sm:gap-8">
      <button type="button" aria-label="Previous month" disabled={atMin} onClick={() => shift(-1)} className="absolute top-0 left-0 grid size-8 place-items-center rounded-full hover:bg-kr-sand/50 disabled:opacity-30">
        <CaretLeftIcon className="size-4" aria-hidden="true" />
      </button>
      <button type="button" aria-label="Next month" onClick={() => shift(1)} className="absolute top-0 right-0 grid size-8 place-items-center rounded-full hover:bg-kr-sand/50">
        <CaretRightIcon className="size-4" aria-hidden="true" />
      </button>
      <Month year={view.y} month={view.m} range={range} min={min} onPick={pick} />
      {months === 2 ? <div className="hidden sm:block"><Month year={next.y} month={next.m} range={range} min={min} onPick={pick} /></div> : null}
    </div>
  );
}
