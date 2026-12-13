import { buttonVariants } from "@/components/ui/button";
import { CmsLink } from "./cms-link";
import type { SectionProps } from "./types";

export function CtaSection({ content }: SectionProps<"cta">) {
  return (
    <section className="mx-auto max-w-5xl px-6 py-12">
      <div className="flex flex-col items-start gap-4 rounded-2xl bg-muted p-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold">{content.heading}</h2>
          {content.body ? <p className="mt-2 text-muted-foreground">{content.body}</p> : null}
        </div>
        <CmsLink href={content.buttonHref} className={buttonVariants({ size: "lg" })}>
          {content.buttonLabel}
        </CmsLink>
      </div>
    </section>
  );
}
