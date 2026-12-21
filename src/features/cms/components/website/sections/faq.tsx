import { PlainText } from "@/features/cms/components/website/plain-text";
import type { SectionProps } from "./types";

export function FaqSection({ content }: SectionProps<"faq">) {
  return (
    <section className="mx-auto max-w-3xl px-6 py-12">
      <h2 className="mb-6 text-2xl font-semibold">{content.heading ?? "Frequently asked questions"}</h2>
      <div className="divide-y rounded-card border">
        {content.items.map((item, i) => (
          <details key={i} className="group p-5">
            <summary className="cursor-pointer list-none font-medium marker:hidden">{item.question}</summary>
            <PlainText text={item.answer} className="mt-3 space-y-3 text-muted-foreground" />
          </details>
        ))}
      </div>
    </section>
  );
}
