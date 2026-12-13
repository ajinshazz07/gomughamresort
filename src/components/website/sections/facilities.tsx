import { facilityIcon } from "@/lib/cms/facility-icons";
import { getPublishedFacilities } from "@/services/cms/public-cms.service";
import type { SectionProps } from "./types";

export async function FacilitiesSection({ content }: SectionProps<"facilities">) {
  const facilities = await getPublishedFacilities();
  if (!facilities.length) return null;
  return (
    <section className="mx-auto max-w-6xl px-6 py-12">
      {content.heading ? <h2 className="mb-6 text-2xl font-semibold">{content.heading}</h2> : null}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Facilities">
        {facilities.map((f) => {
          const Icon = facilityIcon(f.icon);
          return (
            <li key={f.id} className="rounded-xl border p-5">
              <Icon aria-hidden className="mb-3 size-6 text-primary" />
              <h3 className="font-medium">{f.name}</h3>
              {f.description ? <p className="mt-1 text-sm text-muted-foreground">{f.description}</p> : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
