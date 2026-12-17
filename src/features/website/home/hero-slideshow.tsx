"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { HERO_SLIDES } from "./content";
import { AvailabilityBar } from "./availability-bar";

const SLIDE_MS = 7000;

/** The full-screen hero: three photos that cross-fade with a slow zoom, and the availability bar at the bottom. */
export function HeroSlideshow() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const go = (n: number) => setIndex((n + HERO_SLIDES.length) % HERO_SLIDES.length);

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setIndex((i) => (i + 1) % HERO_SLIDES.length), SLIDE_MS);
    return () => clearTimeout(t);
  }, [index, playing]);

  const slide = HERO_SLIDES[index];
  return (
    <section id="home" data-cinematic-hero aria-roledescription="carousel" aria-label="Gomugham photographs" className="relative isolate flex min-h-svh flex-col overflow-hidden bg-kr-charcoal font-kr-label text-kr-ivory">
      {HERO_SLIDES.map((s, i) => (
        <div key={s.src} aria-hidden={i !== index} className={`absolute inset-0 -z-20 transition-opacity duration-[1400ms] ${i === index ? "opacity-100" : "opacity-0"}`}>
          <div key={i === index ? `on-${index}` : `off-${i}`} className={i === index ? "gm-zoom absolute inset-0" : "absolute inset-0"}>
            <Image src={s.src} alt={s.alt} fill sizes="100vw" priority={i === 0} className="object-cover" />
          </div>
        </div>
      ))}
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-kr-charcoal/55 via-kr-charcoal/20 to-kr-charcoal/70" />

      <div className="flex flex-1 flex-col justify-end px-4 pt-32 pb-10 md:px-6">
        <div key={index} className="mx-auto w-full max-w-[1200px]" aria-live="off">
          <p className="eyebrow gm-rise mb-4 text-kr-ivory/85">{slide.kicker}</p>
          <h1 className="ed-hero gm-rise max-w-3xl text-kr-ivory [animation-delay:120ms]">{slide.title}</h1>
          <p className="gm-rise mt-5 max-w-[440px] text-sm leading-relaxed font-light text-kr-ivory/90 [animation-delay:240ms] sm:text-[15px]">{slide.text}</p>
        </div>
        <div className="mx-auto mt-8 flex w-full max-w-[1200px] items-center gap-3">
          <button type="button" aria-label="Previous hero photograph" onClick={() => go(index - 1)} className="grid size-10 place-items-center border border-white/50 hover:bg-white/15"><ChevronLeft className="size-4" /></button>
          <button type="button" aria-label="Next hero photograph" onClick={() => go(index + 1)} className="grid size-10 place-items-center border border-white/50 hover:bg-white/15"><ChevronRight className="size-4" /></button>
          <button type="button" aria-label={playing ? "Pause slideshow" : "Play slideshow"} onClick={() => setPlaying((p) => !p)} className="grid size-10 place-items-center border border-white/50 hover:bg-white/15">{playing ? <Pause className="size-4" /> : <Play className="size-4" />}</button>
          <div className="ml-2 flex gap-2" role="group" aria-label="Slides">
            {HERO_SLIDES.map((s, i) => (
              <button key={s.src} type="button" aria-label={`View slide ${i + 1}: ${s.title}`} aria-current={i === index} onClick={() => setIndex(i)} className={`h-px w-10 ${i === index ? "bg-kr-ivory" : "bg-white/40"}`} />
            ))}
          </div>
        </div>
      </div>

      <div className="px-4 pb-10 md:px-6"><AvailabilityBar id="hero" /></div>
    </section>
  );
}
