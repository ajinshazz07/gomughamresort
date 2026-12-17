import Image from "next/image";
import type { MediaItem } from "@/shared/lib/media-url";

/** Renders a library image filling its (sized) parent. Missing media renders nothing. */
export function CmsImage({ media, className, sizes, preload }: { media: MediaItem | undefined | null; className?: string; sizes: string; preload?: boolean }) {
  if (!media) return null;
  return <Image src={media.url} alt={media.alt} fill sizes={sizes} preload={preload} className={className ?? "object-cover"} />;
}
