import { CmsLink } from "./cms-link";
import type { SectionProps } from "./types";

export function CtaSection({ content }: SectionProps<"cta">) {
  return (
    <section className="mx-auto max-w-[1200px] px-4 pb-12 md:px-6">
      <div className="flex flex-col justify-between gap-6 rounded-card border border-kr-outline-variant bg-kr-surface-low p-6 sm:flex-row sm:items-center md:p-8">
        <div className="flex flex-col gap-1">
          <h2 className="font-kr-display text-[26px] leading-8 font-medium tracking-[-0.01em] text-kr-on-surface md:text-[34px] md:leading-10">{content.heading}</h2>
          {content.body ? <p className="font-kr-body text-base leading-[26px] text-kr-on-surface-variant">{content.body}</p> : null}
        </div>
        <CmsLink
          href={content.buttonHref}
          className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-full bg-kr-primary px-6 py-2 font-kr-body text-sm font-medium text-white transition-colors duration-100 hover:bg-kr-primary-container sm:self-center"
        >
          {content.buttonLabel}
        </CmsLink>
      </div>
    </section>
  );
}
