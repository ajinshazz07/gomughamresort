"use client";

import { useEffect, useState } from "react";
import { CaretDownIcon } from "@/shared/ui/icons";

/** How long the page must stay still before the hint shows (or comes back at the top). */
const IDLE_MS = 1200;
/** Ignore scroll events smaller than this (address-bar resizing on phones, rubber-banding). */
const MIN_SCROLL_DELTA = 4;
/** Within this distance of the top of the page the visitor has not started reading yet. */
const TOP_ZONE = 80;
/** The fixed header is about this tall; the next section must start below it to count as "next". */
const HEADER_OFFSET = 96;

/** The section a "scroll down" should land on: the first one that starts below the header. Falls back to most of a screen. */
function scrollToNextSection() {
  const behavior: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  const sections = Array.from(document.querySelectorAll<HTMLElement>("main section, footer"));
  const next = sections.find((el) => el.getBoundingClientRect().top > HEADER_OFFSET);
  if (next) next.scrollIntoView({ behavior, block: "start" });
  else window.scrollBy({ top: window.innerHeight * 0.85, behavior });
}

/**
 * A small "more below" arrow that nudges up and down. It shows near the top of a page that has more to read, goes away
 * the moment the visitor scrolls, and comes back only if they return to the top and stop. `suppressed` hides it while
 * something else (the enquiry card) is open.
 */
export function ScrollDownButton({ suppressed }: { suppressed: boolean }) {
  const [hint, setHint] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastY = window.scrollY;
    const canScroll = () => document.documentElement.scrollHeight > window.innerHeight + 120;
    const showWhenIdleAtTop = (delay: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => setHint(window.scrollY < TOP_ZONE && canScroll()), delay);
    };

    showWhenIdleAtTop(1200);

    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - lastY) < MIN_SCROLL_DELTA) return;
      lastY = y;
      setHint(false);
      showWhenIdleAtTop(IDLE_MS);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      clearTimeout(timer);
    };
  }, []);

  const visible = hint && !suppressed;
  return (
    <button
      type="button"
      aria-label="Scroll down to the next section"
      aria-hidden={!visible}
      inert={!visible}
      onClick={scrollToNextSection}
      className={`fixed right-[1.25rem] bottom-40 z-40 grid size-12 place-items-center rounded-full border border-kr-primary/20 bg-kr-ivory/95 text-kr-primary shadow-lg shadow-kr-charcoal/15 backdrop-blur-sm transition-[opacity,transform,visibility] duration-500 ease-out hover:bg-kr-lilac focus-visible:ring-4 focus-visible:ring-kr-primary/30 focus-visible:outline-none md:right-[1.75rem] lg:bottom-24 motion-reduce:scale-100 motion-reduce:transition-opacity ${
        visible ? "visible translate-y-0 scale-100 opacity-100" : "invisible pointer-events-none translate-y-2 scale-90 opacity-0"
      }`}
    >
      <CaretDownIcon weight="bold" className="gm-nudge size-5" aria-hidden="true" />
    </button>
  );
}
