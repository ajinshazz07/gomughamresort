import { CmsImage } from "@/features/cms/components/website/cms-image";
import type { SectionProps } from "./types";

export function ImageSection({ content, media }: SectionProps<"image">) {
  const image = media[content.imageId];
  if (!image) return null;
  return (
    <figure className="mx-auto max-w-5xl px-6 py-8">
      <div className="relative aspect-[16/9] overflow-hidden rounded-card bg-muted">
        <CmsImage media={image} sizes="(min-width: 1024px) 1024px, 100vw" />
      </div>
      {content.caption ? <figcaption className="mt-3 text-center text-sm text-muted-foreground">{content.caption}</figcaption> : null}
    </figure>
  );
}
