import type { MediaItem } from "@/shared/lib/media-url";
import type { SectionContent, SectionType } from "@/lib/cms/sections";

export type SectionProps<T extends SectionType> = {
  content: SectionContent<T>;
  media: Record<string, MediaItem>;
  first?: boolean;
};
