import { CmsImage } from "@/features/cms/components/website/cms-image";
import type { SectionProps } from "./types";

export function GallerySection({ content, media }: SectionProps<"gallery">) {
  const images = content.imageIds.map((id) => media[id]).filter(Boolean);
  if (!images.length) return null;
  return (
    <section className="mx-auto max-w-6xl px-6 py-12">
      {content.heading ? <h2 className="mb-6 text-2xl font-semibold">{content.heading}</h2> : null}
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {images.map((image) => (
          <li key={image.id} className="relative aspect-[4/3] overflow-hidden rounded-card bg-muted">
            <CmsImage media={image} sizes="(min-width: 768px) 33vw, 50vw" />
          </li>
        ))}
      </ul>
    </section>
  );
}
