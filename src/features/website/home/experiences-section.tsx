"use client";

import Image from "next/image";
import { useRef, useState, type KeyboardEvent } from "react";
import { EXPERIENCES } from "./content";
import { pickImage, type SiteImages } from "../lib/site-images";

/** Experiences as a tab list beside one large photo: choosing an experience opens its note and swaps the photo. */
export function ExperiencesSection({ images }: { images?: SiteImages }) {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const items = EXPERIENCES.items.map((item, i) => ({ ...item, ...pickImage(images, `experience.${i + 1}`, item) }));

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (active + step + items.length) % items.length;
    setActive(next);
    tabs.current[next]?.focus();
  };

  return (
    <section id="experiences" aria-labelledby="experiences-heading" className="bg-kr-lilac/60 py-20 text-kr-charcoal md:py-28">
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-start gap-12 px-4 md:px-6 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-5">
          <p className="eyebrow mb-3 text-kr-secondary">{EXPERIENCES.eyebrow}</p>
          <h2 id="experiences-heading" className="ed-h2">{EXPERIENCES.title}</h2>
          <p className="mt-4 font-kr-label text-sm leading-relaxed font-light text-kr-charcoal/75 sm:text-[15px]">{EXPERIENCES.intro}</p>
          <div role="tablist" aria-label="Experiences at Gomugham" aria-orientation="vertical" onKeyDown={onKeyDown} className="mt-10 divide-y divide-kr-charcoal/15 border-t border-kr-charcoal/15">
            {items.map((item, i) => {
              const on = i === active;
              return (
                <button
                  key={item.title}
                  ref={(el) => { tabs.current[i] = el; }}
                  type="button"
                  role="tab"
                  id={`experience-tab-${i}`}
                  aria-selected={on}
                  aria-controls="experience-panel"
                  tabIndex={on ? 0 : -1}
                  onClick={() => setActive(i)}
                  className={`group w-full py-5 text-left transition-opacity ${on ? "opacity-100" : "opacity-65 hover:opacity-95"}`}
                >
                  <span className="inline-flex items-baseline gap-4">
                    <span className="eyebrow text-[11px] text-kr-secondary">0{i + 1}</span>
                    <span className="font-kr-wordmark text-xl transition-colors group-hover:text-kr-forest sm:text-2xl">{item.title}</span>
                  </span>
                  {on ? <span className="mt-3 block pl-9 font-kr-label text-sm leading-relaxed font-light text-kr-charcoal/75">{item.text}</span> : null}
                </button>
              );
            })}
          </div>
        </div>

        <div id="experience-panel" role="tabpanel" aria-labelledby={`experience-tab-${active}`} className="lg:col-span-7">
          <div className="relative aspect-[4/3] overflow-hidden rounded-media bg-kr-charcoal lg:ml-auto lg:w-[90%]">
            {items.map((item, i) => (
              <Image
                key={item.title}
                src={item.src}
                alt={i === active ? item.alt : ""}
                aria-hidden={i === active ? undefined : true}
                fill
                sizes="(min-width: 1024px) 620px, 100vw"
                className={`object-cover transition-opacity duration-500 ${i === active ? "opacity-100" : "opacity-0"}`}
              />
            ))}
          </div>
          <div className="relative -mt-10 ml-4 w-[calc(100%-2rem)] max-w-md rounded-card border border-kr-sand bg-kr-ivory p-6 shadow-sm lg:-mt-12 lg:ml-0">
            <p className="eyebrow text-[0.625rem] text-kr-secondary">Arranged at the front desk · 0{active + 1}</p>
            <p className="mt-3 font-kr-wordmark text-xl">{items[active].title}</p>
            <p className="mt-2 font-kr-label text-xs leading-relaxed font-light text-kr-charcoal/70">Ask when you arrive and we will plan it around the tide, the weather and your pace.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
