"use client";

import { useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { guestsText, rememberedStay, roomsText } from "@/features/bookings/lib/stay-card";
import { GuestsPopover } from "@/features/website/home/guests-popover";
import { RangeCalendar } from "@/features/website/home/range-calendar";
import type { DateRange } from "@/features/website/lib/date-range-pick";
import { withSearch } from "@/features/website/lib/search-params";
import { useSearchStore, type Guests } from "@/features/website/lib/search.store";
import { useUrlSearch } from "@/features/website/lib/use-url-search";
import { stayDateLabel } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";

type Props = { action: string; minDate: string; checkInTime: string; checkOutTime: string; children: ReactNode };

/**
 * The stay on the room page, filled from the address or from what was picked earlier in the visit. Each change goes back
 * into the address, which re-prices the stay (`children`).
 */
function Card({ action, minDate, checkInTime, checkOutTime, children }: Props) {
  const router = useRouter();
  const url = useUrlSearch();
  const { range, guests, setRange, setGuests, seed } = useSearchStore();
  const [open, setOpen] = useState<"dates" | "guests" | null>(null);
  const [pending, startTransition] = useTransition();
  const tiles = useRef<HTMLDivElement>(null);

  const go = (r: DateRange, g: Guests) => {
    const stay = rememberedStay(r, g, minDate);
    if (stay) startTransition(() => router.replace(withSearch(action, stay), { scroll: false }));
  };

  // A search in the address wins (a link, a refresh, Back). Without one, carry over what was picked on the home page.
  const key = url ? withSearch(action, url) : "";
  useEffect(() => {
    if (url) return seed(url);
    const s = useSearchStore.getState();
    go(s.range, s.guests);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the address's search changes, not on each pick
  }, [key]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!tiles.current?.contains(e.target as Node)) setOpen(null); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  // The price below belongs to the address; hide it while the tiles show something else.
  const priced = url !== null && url.checkIn === range.checkIn && url.checkOut === range.checkOut;

  const tile = "grid content-start gap-0.5 px-3 py-3 text-left hover:bg-kr-mint/40";
  const label = "text-xs text-muted-foreground";
  const popover = "absolute inset-x-0 z-20 rounded-card border bg-card p-4 shadow-lg";
  const toggle = (which: "dates" | "guests") => () => setOpen(open === which ? null : which);
  const date = (title: string, iso: string, time: string, edge = "") => (
    <button type="button" aria-expanded={open === "dates"} onClick={toggle("dates")} className={`${tile} ${edge}`}>
      <span className={label}>{title}</span>
      <span className="text-sm font-semibold">{iso ? stayDateLabel(iso) : "Select date"}</span>
      <span className={label}>{time}</span>
    </button>
  );

  return (
    <div className="grid gap-4">
      <div ref={tiles} className="relative">
        <div className="grid grid-cols-2 rounded-card border">
          {date("Check-in", range.checkIn, checkInTime)}
          {date("Check-out", range.checkOut, checkOutTime, "border-l")}
          <button type="button" aria-expanded={open === "guests"} onClick={toggle("guests")} className={`${tile} border-t`}>
            <span className={label}>Guests</span>
            <span className="text-sm font-semibold">{guestsText(guests.adults, guests.children)}</span>
          </button>
          <button type="button" aria-expanded={open === "guests"} onClick={toggle("guests")} className={`${tile} border-t border-l`}>
            <span className={label}>No. of rooms</span>
            <span className="text-sm font-semibold">{roomsText(guests.rooms)}</span>
          </button>
        </div>
        {open === "dates" ? (
          <div role="group" aria-label="Choose dates" className={`${popover} top-0 flex justify-center`}>
            <RangeCalendar months={1} checkIn={range.checkIn} checkOut={range.checkOut} min={minDate} onChange={(r) => { setRange(r); if (r.checkOut) { setOpen(null); go(r, guests); } }} />
          </div>
        ) : null}
        {open === "guests" ? (
          <div role="group" aria-label="Choose guests and rooms" className={`${popover} top-full mt-2`}>
            <GuestsPopover {...guests} onChange={(g) => { setGuests(g); go(range, g); }} />
          </div>
        ) : null}
      </div>
      {pending ? <p role="status" className="text-sm text-muted-foreground">Checking your dates…</p> : priced ? children : (
        <Button type="button" size="lg" className="h-12 w-full text-base" onClick={(e) => { e.stopPropagation(); setOpen("dates"); }}>Select dates</Button>
      )}
    </div>
  );
}

export function StayCard(props: Props) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Loading…</p>}>
      <Card {...props} />
    </Suspense>
  );
}
