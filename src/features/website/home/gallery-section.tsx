"use client";

import { X } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { GALLERY } from "./content";

/** A photo grid. Choosing a photo opens it full-screen; Escape or the close button returns focus to the photo. */
export function GallerySection() {
  const [open, setOpen] = useState<number | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((i) => (i === null ? i : (i + 1) % GALLERY.length));
      if (e.key === "ArrowLeft") setOpen((i) => (i === null ? i : (i - 1 + GALLERY.length) % GALLERY.length));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  const close = () => { setOpen(null); opener.current?.focus(); };
  const shown = open === null ? null : GALLERY[open];

  return (
    <section id="gallery" aria-labelledby="gallery-heading" className="bg-kr-charcoal py-24 text-kr-ivory">
      <div className="mx-auto max-w-[1200px] px-4 md:px-6">
        <p className="eyebrow text-kr-ivory/70">Visual chronicle</p>
        <h2 id="gallery-heading" className="ed-h2 mt-4">Light, Sea & Shade</h2>
        <p className="mt-4 font-kr-label text-sm font-light text-kr-ivory/75">Select any photograph to view it full-screen.</p>
        <ul className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-6">
          {GALLERY.map((g, i) => (
            <li key={g.src} className={i === 0 ? "col-span-2 md:col-span-4 md:row-span-2" : i < 3 ? "md:col-span-2" : "md:col-span-3"}>
              <button type="button" aria-label={`Open full-screen view: ${g.title}`} onClick={(e) => { opener.current = e.currentTarget; setOpen(i); }} className="group relative block aspect-[4/3] w-full overflow-hidden md:h-full">
                <Image src={g.src} alt="" fill sizes="(min-width: 768px) 400px, 50vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-kr-charcoal/80 to-transparent p-4 text-left">
                  <span className="ed-h3 block text-lg">{g.title}</span>
                  <span className="eyebrow text-[0.625rem] text-kr-ivory/70">{g.caption}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {shown ? (
        <div role="dialog" aria-modal="true" aria-label={shown.title} className="fixed inset-0 z-50 grid place-items-center bg-kr-charcoal/95 p-4" onClick={close}>
          <button type="button" aria-label="Close full-screen view" onClick={close} autoFocus className="absolute top-5 right-5 grid size-11 place-items-center border border-white/50"><X className="size-5" /></button>
          <div className="relative h-[80svh] w-full max-w-6xl" onClick={(e) => e.stopPropagation()}>
            <Image src={shown.src} alt={shown.title} fill sizes="100vw" className="object-contain" />
          </div>
        </div>
      ) : null}
    </section>
  );
}
