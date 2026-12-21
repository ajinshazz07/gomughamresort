import { PlainText } from "@/features/cms/components/website/plain-text";
import type { SectionProps } from "./types";

export function TextSection({ content }: SectionProps<"text">) {
  return (
    <section className="mx-auto max-w-[1200px] px-4 pb-12 md:px-6">
      <div className="rounded-card border border-kr-outline-variant bg-kr-surface-low p-6 md:p-8">
        <div className="max-w-prose">
          {content.heading ? (
            <h2 className="mb-2 font-kr-display text-[26px] leading-8 font-medium tracking-[-0.01em] text-kr-on-surface md:text-[34px] md:leading-10">
              {content.heading}
            </h2>
          ) : null}
          <PlainText
            text={content.body}
            className="space-y-4 font-kr-body text-base leading-[26px] text-pretty text-kr-on-surface-variant"
          />
        </div>
      </div>
    </section>
  );
}
