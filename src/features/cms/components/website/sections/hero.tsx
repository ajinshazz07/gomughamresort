import { CmsImage } from "@/features/cms/components/website/cms-image";
import { CmsLink } from "./cms-link";
import { HeroWaves } from "./hero-waves";
import type { SectionProps } from "./types";

export function HeroSection({ content, media, first }: SectionProps<"hero">) {
  const image = content.imageId ? media[content.imageId] : undefined;
  const Heading = first ? "h1" : "h2";
  if (content.animation === "waves") {
    return (
      <section className="relative isolate overflow-hidden">
        <HeroWaves />
        <div className="mx-auto flex min-h-[420px] max-w-[1200px] flex-col justify-center gap-6 px-4 py-20 text-white md:min-h-[520px] md:px-6">
          <Heading className="max-w-3xl font-kr-display text-[32px] leading-[38px] font-medium tracking-[-0.015em] text-balance md:text-[52px] md:leading-[58px] md:tracking-[-0.02em]">
            {content.heading}
          </Heading>
          {content.subheading ? <p className="max-w-prose font-kr-body text-base leading-[26px] text-pretty text-white/90">{content.subheading}</p> : null}
          {content.ctaLabel && content.ctaHref ? (
            <div>
              <CmsLink
                href={content.ctaHref}
                className="inline-flex min-h-10 items-center justify-center rounded-md bg-white px-6 py-2 font-kr-body text-sm font-medium text-kr-primary transition-colors duration-100 hover:bg-kr-surface-low"
              >
                {content.ctaLabel}
              </CmsLink>
            </div>
          ) : null}
        </div>
      </section>
    );
  }
  return (
    <section className="mx-auto max-w-[1200px] px-4 pt-8 pb-12 md:px-6">
      <div className={`grid grid-cols-1 items-center gap-8 ${image ? "lg:grid-cols-12" : ""}`}>
        <div className={`flex flex-col gap-6 ${image ? "lg:col-span-6" : ""}`}>
          <div className="flex flex-col gap-4">
            <Heading className="font-kr-display text-[32px] leading-[38px] font-medium tracking-[-0.015em] text-balance text-kr-on-surface md:text-[52px] md:leading-[58px] md:tracking-[-0.02em]">
              {content.heading}
            </Heading>
            {content.subheading ? (
              <p className="max-w-prose font-kr-body text-base leading-[26px] text-pretty text-kr-on-surface-variant">{content.subheading}</p>
            ) : null}
          </div>
          {content.ctaLabel && content.ctaHref ? (
            <div>
              <CmsLink
                href={content.ctaHref}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-kr-primary px-6 py-2 font-kr-body text-sm font-medium text-white transition-colors duration-100 hover:bg-kr-primary-container"
              >
                {content.ctaLabel}
              </CmsLink>
            </div>
          ) : null}
        </div>
        {image ? (
          <div className="lg:col-span-6">
            <div className="relative h-[360px] overflow-hidden rounded-xl border border-kr-outline-variant bg-kr-surface-low md:h-[420px]">
              <CmsImage media={image} sizes="(min-width: 1024px) 560px, 100vw" preload={first} />
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
