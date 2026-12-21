"use client";

import { XIcon } from "@/shared/ui/icons";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { GALLERY as GALLERY_DEFAULTS } from "./content";
import { pickImage, type SiteImages } from "../lib/site-images";

/** Column spans and shapes for the photo grid: wide + narrow, narrow + wide, then two halves. */
const SPANS = [
  "aspect-[4/3] md:aspect-auto md:h-[340px] lg:h-[420px] md:col-span-7",
  "aspect-[4/3] md:aspect-auto md:h-[340px] lg:h-[420px] md:col-span-5",
  "aspect-[4/3] md:aspect-auto md:h-[340px] lg:h-[420px] md:col-span-5",
  "aspect-[4/3] md:aspect-auto md:h-[340px] lg:h-[420px] md:col-span-7",
  "aspect-[4/3] md:aspect-auto md:h-[340px] lg:h-[420px] md:col-span-6",
  "aspect-[4/3] md:aspect-auto md:h-[340px] lg:h-[420px] md:col-span-6",
];

/** A photo grid. Choosing a photo opens it full-screen; Escape or the close button returns focus to the photo. */
export function GallerySection({ images }: { images?: SiteImages }) {
  const GALLERY = GALLERY_DEFAULTS.map((g, i) => ({ ...g, ...pickImage(images, `gallery.${i + 1}`, g) }));
  const [open, setOpen] = useState<number | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((i) => (i === null ? i : (i + 1) % GALLERY_DEFAULTS.length));
      if (e.key === "ArrowLeft") setOpen((i) => (i === null ? i : (i - 1 + GALLERY_DEFAULTS.length) % GALLERY_DEFAULTS.length));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  const close = () => { setOpen(null); opener.current?.focus(); };
  const shown = open === null ? null : GALLERY[open];

  return (
    <section id="gallery" aria-labelledby="gallery-heading" className="bg-kr-ivory py-20 text-kr-charcoal md:py-28">
      <div className="mx-auto max-w-[1200px] px-4 md:px-6">
        <div className="mb-12 max-w-[620px] lg:mb-16">
          <p className="eyebrow mb-3 text-kr-secondary">Visual chronicle</p>
          <h2 id="gallery-heading" className="ed-h2">Light, Sea & Shade</h2>
          <p className="mt-4 font-kr-label text-sm leading-relaxed font-light text-kr-charcoal/75 sm:text-[15px]">Select any photograph to view it full-screen.</p>
        </div>
        <ul className="grid grid-cols-1 gap-5 md:grid-cols-12 lg:gap-6">
          {GALLERY.map((g, i) => (
            <li key={i} className={`group relative overflow-hidden rounded-media bg-kr-sand/30 ${SPANS[i % SPANS.length]}`}>
              <button type="button" aria-label={`Open full-screen view: ${g.title}`} onClick={(e) => { opener.current = e.currentTarget; setOpen(i); }} className="relative block h-full w-full cursor-pointer text-left">
                <Image src={g.src} alt={g.alt} fill sizes="(min-width: 768px) 700px, 100vw" className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]" />
                <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-kr-charcoal/70 via-kr-charcoal/10 to-transparent opacity-80 transition-opacity duration-300 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100" />
                <span className="absolute inset-x-0 bottom-0 p-5 text-kr-ivory transition-opacity duration-300 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                  <span className="block font-kr-wordmark text-xl">{g.title}</span>
                  <span className="eyebrow mt-0.5 block text-[0.625rem] text-kr-ivory/75">{g.caption}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {shown ? (
        <div role="dialog" aria-modal="true" aria-label={shown.title} className="fixed inset-0 z-50 grid place-items-center bg-kr-charcoal/95 p-4" onClick={close}>
          <button type="button" aria-label="Close full-screen view" onClick={close} autoFocus className="absolute top-5 right-5 grid size-11 place-items-center rounded-full border border-white/50"><XIcon className="size-5" /></button>
          <div className="relative h-[80svh] w-full max-w-6xl" onClick={(e) => e.stopPropagation()}>
            <Image src={shown.src} alt={shown.alt} fill sizes="100vw" className="object-contain" />
          </div>
        </div>
      ) : null}
    </section>
  );
}
