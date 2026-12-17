import type { PublishedContent, PublishedSection } from "@/features/cms/lib/publish";
import type { MediaItem } from "@/shared/lib/media-url";
import { getMediaByIds } from "@/features/cms/services/public-cms.service";
import { HeroSection } from "./hero";
import { TextSection } from "./text";
import { ImageSection } from "./image";
import { GallerySection } from "./gallery";
import { FaqSection } from "./faq";
import { CtaSection } from "./cta";
import { FacilitiesSection } from "./facilities";
import { RoomCardsSection } from "./room-cards";

export function imageIdsIn(sections: PublishedSection[]): string[] {
  const ids: string[] = [];
  for (const s of sections) {
    const c = s.content as { imageId?: string; imageIds?: string[] };
    if (c.imageId) ids.push(c.imageId);
    if (Array.isArray(c.imageIds)) ids.push(...c.imageIds);
  }
  return ids;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- content is validated by sectionSchemas before publish */
function renderSection(section: PublishedSection, media: Record<string, MediaItem>, first: boolean) {
  const props = { content: section.content as any, media, first };
  switch (section.type) {
    case "hero":
      return <HeroSection {...props} />;
    case "text":
      return <TextSection {...props} />;
    case "image":
      return <ImageSection {...props} />;
    case "gallery":
      return <GallerySection {...props} />;
    case "faq":
      return <FaqSection {...props} />;
    case "cta":
      return <CtaSection {...props} />;
    case "facilities":
      return <FacilitiesSection {...props} />;
    case "room_cards":
      return <RoomCardsSection {...props} />;
    default:
      return null;
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Renders a page snapshot. */
export async function SectionRenderer({
  content,
  firstIsPageHeading = true,
  builtInMedia = {},
}: {
  content: PublishedContent;
  /** The first section's heading is the page's h1 (false when rendering one section of a longer page). */
  firstIsPageHeading?: boolean;
  /** Images that are not in the media library (the built-in default page). */
  builtInMedia?: Record<string, MediaItem>;
}) {
  const libraryIds = imageIdsIn(content.sections).filter((id) => !(id in builtInMedia));
  const media = { ...(await getMediaByIds(libraryIds)), ...builtInMedia };
  return (
    <>
      {content.sections.map((section, i) => {
        return <div key={section.id}>{renderSection(section, media, firstIsPageHeading && i === 0)}</div>;
      })}
    </>
  );
}
