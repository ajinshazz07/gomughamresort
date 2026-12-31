"use client";

import { CaretLeftIcon, CaretRightIcon, ImagesIcon, XIcon } from "@/shared/ui/icons";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import type { MediaItem } from "@/shared/lib/media-url";

/**
 * Photo mosaic (desktop) / swipe strip (mobile) with a full-screen viewer. `layout="stagger"` is the checkout page's
 * version: every photo in one scrolling column, wide and half-width rows alternating with the right-hand photo set lower.
 */
export function RoomGallery({ images, name, layout = "mosaic" }: { images: MediaItem[]; name: string; layout?: "mosaic" | "stagger" }) {
  const [open, setOpen] = useState<number | null>(null);
  const count = images.length;
  const step = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + count) % count)), [count]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, step]);

  if (!count) return null;
  const smalls = images.slice(1, 5);
  // Fill the 2x2 grid beside the big photo with no gaps for 1-4 small photos.
  const span = (i: number) => (smalls.length === 1 ? "col-span-2 row-span-2" : smalls.length === 2 ? "col-span-2" : smalls.length === 3 && i === 0 ? "col-span-2" : "");
  const thumb = "relative block overflow-hidden bg-muted";
  const img = (m: MediaItem, sizes: string, priority = false) => <Image src={m.url} alt={m.alt} fill sizes={sizes} preload={priority} className="object-cover transition-transform duration-300 hover:scale-105" />;

  const stagger = layout === "stagger";
  return (
    <>
      {stagger ? (
        <ul aria-label={`${name} photos`} className="grid grid-cols-2 gap-3 pb-6 md:gap-4">
          {images.map((m, i) => {
            const wide = i % 3 === 0;
            return (
              <li key={m.id} className={`${wide ? "col-span-2" : i % 3 === 2 ? "mt-8 md:mt-12" : ""}`}>
                <button type="button" onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1} of ${count}`} className={`${thumb} w-full rounded-card ${wide ? "aspect-[16/10]" : "aspect-[4/5]"}`}>
                  {img(m, wide ? "(min-width: 1024px) 45rem, 100vw" : "(min-width: 1024px) 22rem, 50vw", i === 0)}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {/* Mobile: swipe strip */}
      {stagger ? null : <ul aria-label={`${name} photos`} className="-mx-6 flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 sm:hidden">
        {images.map((m, i) => (
          <li key={m.id} className="w-[85%] shrink-0 snap-center">
            <button type="button" onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1} of ${count}`} className={`${thumb} aspect-[4/3] w-full rounded-card`}>{img(m, "85vw", i === 0)}</button>
          </li>
        ))}
      </ul>}
      {/* Desktop: one large photo and up to four small ones */}
      {stagger ? null : <div className="relative hidden gap-3 sm:grid sm:grid-cols-4 sm:grid-rows-2">
        <button type="button" onClick={() => setOpen(0)} aria-label={`Open photo 1 of ${count}`} className={`${thumb} col-span-2 row-span-2 aspect-[4/3] rounded-card`}>{img(images[0], "(min-width: 1024px) 40rem, 50vw", true)}</button>
        {smalls.map((m, i) => (
          <button key={m.id} type="button" onClick={() => setOpen(i + 1)} aria-label={`Open photo ${i + 2} of ${count}`} className={`${thumb} rounded-card ${span(i)}`}>
            {img(m, "(min-width: 1024px) 20rem, 25vw")}
            {i === smalls.length - 1 && count > 5 ? <span className="pointer-events-none absolute inset-0 grid place-items-center bg-kr-ink/55 text-base font-semibold text-white">+{count - 5} more</span> : null}
          </button>
        ))}
        {count > 1 ? (
          <button type="button" onClick={() => setOpen(0)} className="absolute right-3 bottom-3 inline-flex items-center gap-2 rounded-full bg-kr-surface px-4 py-2 text-xs font-semibold text-kr-charcoal shadow">
            <ImagesIcon className="size-4" aria-hidden="true" /> View photos
          </button>
        ) : null}
      </div>}
      {open !== null ? (
        <div role="dialog" aria-modal="true" aria-label={`${name} photos`} className="fixed inset-0 z-50 flex items-center justify-center bg-kr-ink/90 p-4" onClick={() => setOpen(null)}>
          <button type="button" onClick={() => setOpen(null)} aria-label="Close photos" className="absolute top-4 right-4 inline-flex size-11 items-center justify-center rounded-full bg-white/15 text-white"><XIcon className="size-5" aria-hidden="true" /></button>
          {count > 1 ? <button type="button" onClick={(e) => { e.stopPropagation(); step(-1); }} aria-label="Previous photo" className="absolute left-3 inline-flex size-11 items-center justify-center rounded-full bg-white/15 text-white"><CaretLeftIcon className="size-5" aria-hidden="true" /></button> : null}
          <div className="relative h-[80vh] w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <Image src={images[open].url} alt={images[open].alt} fill sizes="100vw" className="rounded-card object-contain" />
          </div>
          {count > 1 ? <button type="button" onClick={(e) => { e.stopPropagation(); step(1); }} aria-label="Next photo" className="absolute right-3 inline-flex size-11 items-center justify-center rounded-full bg-white/15 text-white"><CaretRightIcon className="size-5" aria-hidden="true" /></button> : null}
          <p className="absolute bottom-4 text-sm text-white/80">{open + 1} / {count}</p>
        </div>
      ) : null}
    </>
  );
}
