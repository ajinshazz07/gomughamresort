import { CmsImage } from "@/features/cms/components/website/cms-image";
import { CmsLink } from "./cms-link";
import { CinematicHero } from "./hero-cinematic";
import { HeroWaves } from "./hero-waves";
import type { SectionProps } from "./types";

// Dark green (the primary colour) laid over the photo: opacity at the dark edge, the middle and the light edge.
const FADE = { light: [0.55, 0.25, 0], medium: [0.78, 0.45, 0.08], strong: [0.92, 0.68, 0.3] } as const;
const rgba = (a: number) => `rgba(1,45,29,${a})`;

function fadeBackground(strength: keyof typeof FADE, direction: "left" | "bottom"): string {
  const [a, b, c] = FADE[strength];
  const to = direction === "left" ? "to right" : "to top";
  return `linear-gradient(${to}, ${rgba(a)} 0%, ${rgba(b)} 55%, ${rgba(c)} 100%)`;
}

export function HeroSection({ content, media, first }: SectionProps<"hero">) {
  if (content.animation === "zoom") return <CinematicHero content={content} media={media} first={first} />;
  const image = content.imageId ? media[content.imageId] : undefined;
  const waves = content.animation === "waves";
  const dark = Boolean(image) || waves;
  const Heading = first ? "h1" : "h2";
  // Pages published before these options existed have neither field.
  const strength = content.fadeStrength ?? "medium";
  const direction = content.fadeDirection ?? "left";
  const [, middle] = FADE[strength];

  const text = (
    <div className={`relative mx-auto flex max-w-[1200px] flex-col justify-center gap-6 px-4 md:px-6 ${dark ? "min-h-[440px] py-20 text-white md:min-h-[560px]" : "pt-8 pb-12"}`}>
      <div className="flex max-w-2xl flex-col gap-4">
        <Heading
          className={`font-kr-wordmark font-light text-[32px] leading-[38px] font-medium tracking-[-0.015em] text-balance md:text-[52px] md:leading-[58px] md:tracking-[-0.02em] ${dark ? "" : "text-kr-on-surface"}`}
        >
          {content.heading}
        </Heading>
        {content.subheading ? (
          <p className={`max-w-prose font-kr-body text-base leading-[26px] text-pretty ${dark ? "text-white/90" : "text-kr-on-surface-variant"}`}>{content.subheading}</p>
        ) : null}
      </div>
      {content.ctaLabel && content.ctaHref ? (
        <div>
          <CmsLink
            href={content.ctaHref}
            className={`inline-flex min-h-10 items-center justify-center rounded-full px-6 py-2 font-kr-body text-sm font-medium transition-colors duration-100 ${
              dark ? "bg-white text-kr-primary hover:bg-kr-surface-low" : "bg-kr-primary text-white hover:bg-kr-primary-container"
            }`}
          >
            {content.ctaLabel}
          </CmsLink>
        </div>
      ) : null}
    </div>
  );

  if (!dark) return <section>{text}</section>;

  return (
    <section className="relative isolate mb-12 overflow-hidden bg-kr-primary">
      {image ? (
        <div className="absolute inset-0">
          <CmsImage media={image} sizes="100vw" preload={first} />
        </div>
      ) : null}
      {waves ? <HeroWaves overlay={Boolean(image)} /> : null}
      {/* Even tint on phones, where the text spans the whole width, then the chosen direction from tablet up. */}
      {image ? <div className="absolute inset-0 md:hidden" style={{ background: rgba(Math.min(0.9, middle + 0.15)) }} /> : null}
      {image ? <div className="absolute inset-0 hidden md:block" style={{ background: fadeBackground(strength, direction) }} /> : null}
      {image ? <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-kr-surface to-transparent" /> : null}
      {text}
    </section>
  );
}
