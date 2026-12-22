"use client";

import { ArrowRightIcon } from "@/shared/ui/icons";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { guestsLabel } from "@/features/website/lib/date-range-pick";
import { useSearchStore } from "@/features/website/lib/search.store";
import { GuestsPopover } from "./guests-popover";
import { RangeCalendar } from "./range-calendar";

const subscribeNever = () => () => {};
const browserToday = () => new Date().toLocaleDateString("en-CA");
const serverToday = () => undefined;

const short = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Dates and guests, sent to /book (which checks live availability). Used in the hero and again near the end of the page. */
export function AvailabilityBar({ id, roomType, label = "Search", onDark = false }: { id: string; roomType?: string; label?: string; onDark?: boolean }) {
  const today = useSyncExternalStore(subscribeNever, browserToday, serverToday);
  // Dates and guests are shared by every search bar on the page (hero, bottom bar, phone dock).
  const range = useSearchStore((s) => s.range);
  const setRange = useSearchStore((s) => s.setRange);
  const guests = useSearchStore((s) => s.guests);
  const setGuests = useSearchStore((s) => s.setGuests);
  const [open, setOpen] = useState<"dates" | "guests" | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  // The calendar and guests panel open below the bar, which in the hero sits near the bottom of the screen: bring the
  // whole panel into view (also inside the phone dock's own scroll area) instead of leaving it under the fold.
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => popRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    return () => cancelAnimationFrame(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!formRef.current?.contains(e.target as Node)) setOpen(null); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const pill = "rounded-[1.75rem] bg-kr-charcoal/[0.06] px-6 py-4 text-left text-kr-charcoal";
  const popover = "scroll-mb-6 absolute top-full left-0 max-lg:static z-30 mt-3 rounded-[1.75rem] border border-kr-sand bg-kr-ivory p-6 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.45)]";

  return (
    <form
      ref={formRef}
      id={`${id}-availability`}
      action="/#accommodation"
      method="get"
      aria-label="Suite availability search"
      onSubmit={(e) => { if (!range.checkIn || !range.checkOut) { e.preventDefault(); setOpen("dates"); } }}
      className="relative mx-auto flex w-full max-w-[1160px] flex-col gap-3 rounded-[2rem] bg-kr-ivory p-3 text-kr-charcoal shadow-[0_24px_60px_-24px_rgba(0,0,0,0.45)] lg:flex-row"
    >
      <div className="relative flex-[1.6]">
        <button type="button" aria-expanded={open === "dates"} onClick={() => setOpen(open === "dates" ? null : "dates")} className={`${pill} grid w-full grid-cols-[1fr_auto_1fr] items-center gap-4`}>
          <span><span className="block font-kr-label text-sm text-kr-charcoal/70">Check-in</span><span className={`block font-kr-label text-lg ${range.checkIn ? "" : "text-kr-charcoal/45"}`}>{range.checkIn ? short(range.checkIn) : "Select Date"}</span></span>
          <ArrowRightIcon className="size-5" aria-hidden="true" />
          <span><span className="block font-kr-label text-sm text-kr-charcoal/70">Check-out</span><span className={`block font-kr-label text-lg ${range.checkOut ? "" : "text-kr-charcoal/45"}`}>{range.checkOut ? short(range.checkOut) : "Select Date"}</span></span>
        </button>
        {open === "dates" ? <div ref={popRef} className={popover}><RangeCalendar checkIn={range.checkIn} checkOut={range.checkOut} min={today ?? ""} onChange={(r) => { setRange(r); if (r.checkOut) setOpen(null); }} /></div> : null}
      </div>
      <div className="relative flex-1">
        <button type="button" aria-expanded={open === "guests"} onClick={() => setOpen(open === "guests" ? null : "guests")} className={`${pill} block w-full`}>
          <span className="block font-kr-label text-sm text-kr-charcoal/70">Guests</span>
          <span className="block font-kr-label text-lg">{guestsLabel(guests.adults, guests.children, guests.rooms)}</span>
        </button>
        {open === "guests" ? <div ref={popRef} className={`${popover} w-full min-w-72`}><GuestsPopover {...guests} onChange={setGuests} /></div> : null}
      </div>
      <input type="hidden" name="checkIn" value={range.checkIn} />
      <input type="hidden" name="checkOut" value={range.checkOut} />
      <input type="hidden" name="adults" value={guests.adults} />
      <input type="hidden" name="children" value={guests.children} />
      <input type="hidden" name="rooms" value={guests.rooms} />
      {roomType ? <input type="hidden" name="roomType" value={roomType} /> : null}
      <button type="submit" className={`eyebrow rounded-[1.75rem] px-10 py-5 text-kr-ivory transition-colors lg:min-w-[12rem] ${onDark ? "bg-kr-charcoal hover:bg-kr-ink" : "bg-kr-navy hover:bg-kr-navy-deep"}`}>{label}</button>
    </form>
  );
}
