import Link from "next/link";
import { CmsImage } from "@/features/cms/components/website/cms-image";
import { getPublicRoomTypes } from "@/features/rooms/services/public-rooms.service";
import { CmsLink } from "./cms-link";
import { HeroBookingBar } from "./hero-booking-bar";
import type { SectionProps } from "./types";

const outline = "eyebrow inline-flex min-h-12 items-center justify-center border border-white/70 px-8 text-kr-ivory transition-colors duration-200 hover:bg-white/15";

/** The full-screen hero: a slowly zooming photo, the name as a wide-spaced wordmark and a booking bar at the bottom. */
export async function CinematicHero({ content, media, first }: SectionProps<"hero">) {
  const image = content.imageId ? media[content.imageId] : undefined;
  const Heading = first ? "h1" : "h2";
  const rooms = (await getPublicRoomTypes()).map((r) => ({ slug: r.slug, name: r.name }));

  return (
    <section data-cinematic-hero className="relative isolate flex min-h-svh flex-col overflow-hidden bg-kr-ink font-kr-label text-kr-ivory">
      {image ? (
        <div className="gm-zoom absolute inset-0 -z-20">
          <CmsImage media={image} sizes="100vw" preload={first} />
        </div>
      ) : null}
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/45 via-black/20 to-black/65" />

      <div className="flex flex-1 flex-col items-center justify-center px-4 pt-28 pb-10 text-center">
        <svg className="gm-rise mb-8 h-9 w-9 text-kr-ivory/80" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden="true">
          <circle cx="16" cy="5" r="2" />
          <path d="M16 7v12M12 11h8M8 22c2.7 0 2.7-2 5.3-2s2.7 2 5.4 2 2.7-2 5.3-2" strokeLinecap="round" />
        </svg>
        <Heading className="wordmark gm-rise block pl-[0.42em] text-[2.2rem] leading-none text-kr-ivory sm:text-5xl md:text-[4.25rem]">{content.heading}</Heading>
        {content.subheading ? (
          <p className="gm-rise mt-8 max-w-2xl font-kr-wordmark text-2xl leading-snug text-kr-ivory/95 [animation-delay:200ms] md:text-[1.9rem]">{content.subheading}</p>
        ) : null}
        {content.eyebrow ? <p className="eyebrow gm-rise mt-6 text-kr-ivory/75 [animation-delay:300ms]">{content.eyebrow}</p> : null}
        <div className="gm-rise mt-10 flex flex-wrap justify-center gap-4 [animation-delay:400ms]">
          {content.ctaLabel && content.ctaHref ? (
            <CmsLink href={content.ctaHref} className={outline}>{content.ctaLabel}</CmsLink>
          ) : null}
          <Link href="/book" className={outline}>Book a stay</Link>
        </div>
      </div>

      <div className="gm-rise px-4 pb-10 md:px-6 [animation-delay:500ms]">
        <HeroBookingBar rooms={rooms} />
      </div>
    </section>
  );
}
