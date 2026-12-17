import { PlainText } from "@/features/cms/components/website/plain-text";
import type { SectionProps } from "./types";

export function TextSection({ content }: SectionProps<"text">) {
  return (
    <section className="mx-auto max-w-3xl px-6 py-12">
      {content.heading ? <h2 className="mb-4 text-2xl font-semibold">{content.heading}</h2> : null}
      <PlainText text={content.body} className="space-y-4 leading-7 text-muted-foreground" />
    </section>
  );
}
