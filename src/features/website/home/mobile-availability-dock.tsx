"use client";

import { CalendarBlankIcon, CaretUpIcon, XIcon } from "@/shared/ui/icons";
import { useEffect, useState } from "react";
import { AvailabilityBar } from "./availability-bar";

/**
 * Phone-only bottom bar. Once the booking card in the hero has scrolled away, a "Check availability" bar stays pinned
 * to the bottom of the screen like a bottom navigation bar; tapping it opens the same dates-and-guests form above it.
 * It steps aside while another booking form or the footer is on screen.
 */
export function MobileAvailabilityDock() {
  const [covered, setCovered] = useState(false);
  const [heroBarSeen, setHeroBarSeen] = useState(true);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const watch = [
      ...document.querySelectorAll<HTMLElement>('form[aria-label="Suite availability search"]'),
      ...document.querySelectorAll<HTMLElement>("footer"),
    ].filter((el) => !el.closest("[data-availability-dock]"));
    const hero = document.querySelector<HTMLElement>("#home form");
    const visible = new Set<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          // The hero card only counts as seen while at least half of it is on screen.
          if (e.isIntersecting && (e.target !== hero || e.intersectionRatio >= 0.5)) visible.add(e.target);
          else visible.delete(e.target);
        }
        setHeroBarSeen(hero ? visible.has(hero) : false);
        setCovered([...visible].some((el) => el !== hero));
      },
      { threshold: [0, 0.5] },
    );
    watch.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  if (heroBarSeen || covered) return null;

  return (
    <div data-availability-dock className="fixed inset-x-0 bottom-0 z-40 md:hidden">
      {open ? (
        <div className="relative max-h-[75svh] overflow-y-auto border-t border-kr-sand bg-kr-ivory">
          <button type="button" aria-label="Close availability form" onClick={() => setOpen(false)} className="absolute top-2 right-2 z-10 grid size-8 place-items-center text-kr-charcoal">
            <XIcon className="size-4" aria-hidden="true" />
          </button>
          <AvailabilityBar id="dock" />
        </div>
      ) : null}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="eyebrow flex w-full items-center justify-center gap-3 bg-kr-navy px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-kr-ivory shadow-[0_-12px_30px_-12px_rgba(0,0,0,0.45)]"
      >
        <CalendarBlankIcon className="size-4" aria-hidden="true" />
        {open ? "Hide dates & guests" : "Check availability"}
        <CaretUpIcon className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
    </div>
  );
}
