import type { Metadata } from "next";
import { SectionRenderer } from "@/features/cms/components/website/sections/section-renderer";
import { metadataFor } from "@/features/cms/services/page-metadata";
import { getPublishedPage } from "@/features/cms/services/public-cms.service";
import { DEFAULT_HOME, HERO_FALLBACK } from "@/features/website/lib/default-home";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublishedPage("home");
  if (page) return metadataFor(page, "/");
  return {};
}

/** The published "home" page from the admin CMS; until one exists, the built-in design with the same sections. */
export default async function HomePage() {
  const page = await getPublishedPage("home");
  if (page) {
    // A hero with no photo chosen yet shows the built-in sea photo, so the page matches the design. Choosing one in the admin replaces it.
    const sections = page.sections.map((s, i) => (i === 0 && s.type === "hero" && !s.content.imageId ? { ...s, content: { ...s.content, imageId: HERO_FALLBACK.id } } : s));
    return <SectionRenderer content={{ ...page, sections }} builtInMedia={{ [HERO_FALLBACK.id]: HERO_FALLBACK }} />;
  }
  return <SectionRenderer content={DEFAULT_HOME} builtInMedia={{ [HERO_FALLBACK.id]: HERO_FALLBACK }} />;
}
