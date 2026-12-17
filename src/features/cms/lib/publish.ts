import { parseSectionContent, type SectionType } from "@/features/cms/schemas/sections";

export type PublishedSection = { id: string; type: SectionType; content: Record<string, unknown> };

export type PublishedContent = {
  version: 1;
  title: string;
  seo: {
    title: string;
    description: string | null;
    canonicalUrl: string | null;
    ogImageId: string | null;
    noIndex: boolean;
  };
  /** Menu settings are frozen with the page, so they change only on Publish. */
  nav: { show: boolean; order: number };
  sections: PublishedSection[];
};

export type PageForPublish = {
  title: string;
  seo_title: string | null;
  seo_description: string | null;
  canonical_url: string | null;
  og_image_id: string | null;
  no_index: boolean;
  show_in_nav?: boolean;
  nav_order?: number;
};

export type SectionRow = { id: string; section_type: string; content_json: unknown; sort_order: number };

export type PublishError = { sectionId: string | null; position: number; messages: string[] };

/** Validates every draft section and builds the frozen snapshot the public site reads. */
export function buildPublishedContent(
  page: PageForPublish,
  sections: SectionRow[],
): { ok: true; content: PublishedContent } | { ok: false; errors: PublishError[] } {
  if (sections.length === 0) {
    return { ok: false, errors: [{ sectionId: null, position: 0, messages: ["Add at least one section before publishing."] }] };
  }

  const ordered = [...sections].sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
  const errors: PublishError[] = [];
  const published: PublishedSection[] = [];

  ordered.forEach((section, index) => {
    const type = section.section_type as SectionType;
    const parsed = parseSectionContent(type, section.content_json);
    if (parsed.ok) published.push({ id: section.id, type, content: parsed.data });
    else errors.push({ sectionId: section.id, position: index + 1, messages: parsed.errors });
  });

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    content: {
      version: 1,
      title: page.title,
      seo: {
        title: page.seo_title || page.title,
        description: page.seo_description || null,
        canonicalUrl: page.canonical_url || null,
        ogImageId: page.og_image_id || null,
        noIndex: page.no_index,
      },
      nav: { show: page.show_in_nav ?? false, order: page.nav_order ?? 0 },
      sections: published,
    },
  };
}
