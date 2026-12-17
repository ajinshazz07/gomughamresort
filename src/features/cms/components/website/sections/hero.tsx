import { buttonVariants } from "@/shared/ui/button";
import { CmsImage } from "@/features/cms/components/website/cms-image";
import { CmsLink } from "./cms-link";
import type { SectionProps } from "./types";

export function HeroSection({ content, media, first }: SectionProps<"hero">) {
  const image = content.imageId ? media[content.imageId] : undefined;
  const Heading = first ? "h1" : "h2";
  return (
    <section className="relative isolate overflow-hidden">
      {image ? (
        <div className="absolute inset-0 -z-10">
          <CmsImage media={image} sizes="100vw" preload={first} />
          <div className="absolute inset-0 bg-black/45" />
        </div>
      ) : null}
      <div
        className={`mx-auto flex max-w-5xl flex-col items-start gap-5 px-6 py-24 sm:py-32 ${image ? "text-white" : ""}`}
      >
        <Heading className="max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">{content.heading}</Heading>
        {content.subheading ? <p className="max-w-2xl text-lg opacity-90">{content.subheading}</p> : null}
        {content.ctaLabel && content.ctaHref ? (
          <CmsLink href={content.ctaHref} className={buttonVariants({ size: "lg" })}>
            {content.ctaLabel}
          </CmsLink>
        ) : null}
      </div>
    </section>
  );
}
