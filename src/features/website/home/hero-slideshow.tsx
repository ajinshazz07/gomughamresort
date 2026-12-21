"use client";

import { CaretLeftIcon, CaretRightIcon, PauseIcon, PlayIcon } from "@/shared/ui/icons";
import Image from "next/image";
import { useEffect, useState } from "react";
import { HERO_SLIDES } from "./content";
import { pickImage, type SiteImages } from "../lib/site-images";
import { AvailabilityBar } from "./availability-bar";

const SLIDE_MS = 7000;

/** The full-screen hero: three photos that cross-fade with a slow zoom, and the availability bar at the bottom. */
export function HeroSlideshow({ images }: { images?: SiteImages }) {
  const slides = HERO_SLIDES.map((s, i) => ({ ...s, ...pickImage(images, `hero.${i + 1}`, s) }));
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const go = (n: number) => setIndex((n + HERO_SLIDES.length) % HERO_SLIDES.length);

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setIndex((i) => (i + 1) % HERO_SLIDES.length), SLIDE_MS);
    return () => clearTimeout(t);
  }, [index, playing]);

  const slide = slides[index];
  const arrow = "grid size-9 place-items-center text-kr-ivory/75 transition-colors hover:text-kr-ivory";
  return (
    <section id="home" data-cinematic-hero aria-roledescription="carousel" aria-label="Gomugham photographs" className="relative isolate flex min-h-[88svh] flex-col bg-kr-charcoal font-kr-label text-kr-ivory">
      <div className="absolute inset-0 -z-20 overflow-hidden">
        {slides.map((s, i) => (
          <div key={i} aria-hidden={i !== index} className={`absolute inset-0 transition-opacity duration-[1400ms] ${i === index ? "opacity-100" : "opacity-0"}`}>
            <div key={i === index ? `on-${index}` : `off-${i}`} className={i === index ? "gm-zoom absolute inset-0" : "absolute inset-0"}>
              <Image src={s.src} alt={s.alt} fill sizes="100vw" priority={i === 0} className="object-cover object-center" />
            </div>
          </div>
        ))}
      </div>
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-kr-charcoal/70 via-kr-charcoal/35 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 -z-10 h-44 bg-gradient-to-t from-kr-charcoal/55 to-transparent" />

      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-center px-6 pt-32 pb-10 sm:px-10 xl:px-16 xl:pt-52">
        <div key={index} className="max-w-[540px]" aria-live="off">
          <p className="eyebrow gm-rise mb-4 text-kr-ivory/85">{slide.kicker}</p>
          <h1 className="ed-hero gm-rise text-kr-ivory [animation-delay:120ms]">{slide.title}</h1>
          <p className="gm-rise mt-5 max-w-[440px] text-sm leading-relaxed font-light text-kr-ivory/90 [animation-delay:240ms] sm:text-[15px]">{slide.text}</p>
        </div>
      </div>

      <div className="flex items-center justify-center gap-3 px-4 pb-6">
        <button type="button" aria-label="Previous hero photograph" onClick={() => go(index - 1)} className={arrow}><CaretLeftIcon className="size-4" /></button>
        <div className="flex items-center gap-1.5" role="group" aria-label="Slides">
          {slides.map((s, i) => (
            <button key={i} type="button" aria-label={`View slide ${i + 1}: ${s.title}`} aria-current={i === index} onClick={() => setIndex(i)} className="grid size-5 place-items-center">
              <span className={`block size-2.5 rounded-full border transition-all duration-300 ${i === index ? "scale-110 border-kr-ivory bg-kr-ivory" : "border-kr-ivory/75 bg-transparent"}`} />
            </button>
          ))}
        </div>
        <button type="button" aria-label="Next hero photograph" onClick={() => go(index + 1)} className={arrow}><CaretRightIcon className="size-4" /></button>
        <button type="button" aria-label={playing ? "Pause slideshow" : "Play slideshow"} onClick={() => setPlaying((p) => !p)} className="ml-1 grid size-8 place-items-center rounded-full border border-kr-ivory/30 text-kr-ivory/75 transition-colors hover:text-kr-ivory">{playing ? <PauseIcon className="size-4" /> : <PlayIcon className="size-4" />}</button>
      </div>

      <div className="relative z-20 -mb-16 px-4 md:px-6"><AvailabilityBar id="hero" /></div>
    </section>
  );
}
