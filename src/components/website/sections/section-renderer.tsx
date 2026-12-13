import type { PublishedContent, PublishedSection } from "@/lib/cms/publish";
import type { MediaItem } from "@/lib/media-url";
import { getMediaByIds } from "@/services/cms/public-cms.service";
import { HeroSection } from "./hero";
import { TextSection } from "./text";
import { ImageSection } from "./image";
import { GallerySection } from "./gallery";
import { FaqSection } from "./faq";
import { CtaSection } from "./cta";
import { FacilitiesSection } from "./facilities";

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
    default:
      return null;
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Renders a page snapshot. `renderInvalid` lets the admin preview show broken sections instead of hiding them. */
export async function SectionRenderer({
  content,
  renderSectionWrapper,
}: {
  content: PublishedContent;
  renderSectionWrapper?: (section: PublishedSection, node: React.ReactNode) => React.ReactNode;
}) {
  const media = await getMediaByIds(imageIdsIn(content.sections));
  return (
    <>
      {content.sections.map((section, i) => {
        const node = renderSection(section, media, i === 0);
        return <div key={section.id}>{renderSectionWrapper ? renderSectionWrapper(section, node) : node}</div>;
      })}
    </>
  );
}
