import { CmsImage } from "@/features/cms/components/website/cms-image";
import { FacilityGlyph } from "@/features/cms/components/website/facility-glyph";
import { getPublishedFacilities } from "@/features/cms/services/public-cms.service";
import type { SectionProps } from "./types";

export async function FacilitiesSection({ content }: SectionProps<"facilities">) {
  const facilities = await getPublishedFacilities();
  if (!facilities.length) return null;
  return (
    <section className="mx-auto max-w-6xl px-6 py-12">
      {content.heading ? <h2 className="mb-6 text-2xl font-semibold">{content.heading}</h2> : null}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Facilities">
        {facilities.map((f) => {
          return (
            <li key={f.id} className="overflow-hidden rounded-card border">
              {f.image ? (
                <div className="relative aspect-[4/3] bg-muted">
                  <CmsImage media={f.image} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" />
                </div>
              ) : null}
              <div className="p-5">
              <FacilityGlyph name={f.icon} className="mb-3 size-6 text-primary" />
              <h3 className="font-medium">{f.name}</h3>
              {f.description ? <p className="mt-1 text-sm text-muted-foreground">{f.description}</p> : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
