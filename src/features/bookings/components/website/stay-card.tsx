"use client";

import { useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { CARD_BAND, CARD_BUTTON, cardDate, guestsText, rememberedStay, roomsText } from "@/features/bookings/lib/stay-card";
import { GuestsPopover } from "@/features/website/home/guests-popover";
import { RangeCalendar } from "@/features/website/home/range-calendar";
import type { DateRange } from "@/features/website/lib/date-range-pick";
import { withSearch } from "@/features/website/lib/search-params";
import { useSearchStore, type Guests } from "@/features/website/lib/search.store";
import { useUrlSearch } from "@/features/website/lib/use-url-search";
import { Button } from "@/shared/ui/button";
import { CaretDownIcon } from "@/shared/ui/icons";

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

  const tile = "grid min-w-0 content-start gap-0.5 rounded-[8px] px-2 py-2 text-left hover:bg-kr-sky/20";
  const label = "flex items-center gap-1.5 text-sm whitespace-nowrap text-muted-foreground";
  const caret = <CaretDownIcon className="size-3 text-kr-secondary" aria-hidden="true" />;
  const value = "text-[15px] leading-snug font-semibold tracking-tight";
  const popover = "absolute -inset-x-3 z-20 rounded-card border bg-card p-3 shadow-lg";
  const toggle = (which: "dates" | "guests") => () => setOpen(open === which ? null : which);
  const date = (title: string, iso: string, time: string) => (
    <button type="button" aria-expanded={open === "dates"} onClick={toggle("dates")} className={tile}>
      <span className={label}>{title}{caret}</span>
      <span className={value}>{iso ? cardDate(iso) : "Select date"}</span>
      <span className="text-xs font-medium text-muted-foreground">{time}</span>
    </button>
  );

  return (
    <div>
      <div className="rounded-t-[12px] bg-linear-to-br from-[#fde8d3] via-[#e9e8e8] to-[#cfe5fb] px-4 pt-7 pb-5">
      <div ref={tiles} className="relative">
        <div className="grid grid-cols-[1fr_1px_1fr] gap-x-1 gap-y-2 rounded-[10px] bg-white p-2">
          {date("Check-in", range.checkIn, checkInTime)}
          <span className="my-1 bg-black/10" aria-hidden="true" />
          {date("Check-out", range.checkOut, checkOutTime)}
          <span className="col-span-3 mx-2 h-px bg-black/10" aria-hidden="true" />
          <button type="button" aria-expanded={open === "guests"} onClick={toggle("guests")} className={tile}>
            <span className={label}>Guests{caret}</span>
            <span className={value}>{guestsText(guests.adults, guests.children)}</span>
          </button>
          <span className="my-1 bg-black/10" aria-hidden="true" />
          <button type="button" aria-expanded={open === "guests"} onClick={toggle("guests")} className={tile}>
            <span className={label}>No. of Rooms</span>
            <span className={value}>{roomsText(guests.rooms)}</span>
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
      </div>
      {pending ? <p role="status" className={`${CARD_BAND} text-sm text-muted-foreground`}>Checking your dates…</p> : priced ? children : (
        <><p className={`${CARD_BAND} text-sm text-muted-foreground`}>Pick your dates to see the total.</p>
        <Button type="button" size="lg" className={CARD_BUTTON} onClick={(e) => { e.stopPropagation(); setOpen("dates"); }}>Select dates</Button></>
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
