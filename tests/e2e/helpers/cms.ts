import { buildPublishedContent } from "../../../src/features/cms/lib/publish";
import type { SectionType } from "../../../src/features/cms/schemas/sections";
import { serviceClient } from "./supabase-admin";

type TestSection = { type: SectionType; content: Record<string, unknown> };
type TestPage = {
  slug: string;
  title: string;
  sections: TestSection[];
  showInNav?: boolean;
  navOrder?: number;
  seoTitle?: string;
  noIndex?: boolean;
};

/** Clears the public CMS cache after writing rows directly (dev server only). */
export async function refreshPublicCms(): Promise<void> {
  const res = await fetch(`${process.env.E2E_BASE_URL ?? "http://localhost:3000"}/api/test/revalidate-cms`, { method: "POST" });
  if (res.status !== 204) throw new Error(`cache refresh failed: ${res.status}`);
}

export const uniqueSlug = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

async function insertPage(input: TestPage) {
  const db = serviceClient();
  const { data: page, error } = await db
    .from("cms_pages")
    .insert({
      title: input.title,
      slug: input.slug,
      seo_title: input.seoTitle ?? null,
      no_index: input.noIndex ?? false,
      show_in_nav: input.showInNav ?? false,
      nav_order: input.navOrder ?? 0,
    })
    .select("*")
    .single();
  if (error || !page) throw error ?? new Error("page insert failed");

  const rows = input.sections.map((s, i) => ({ page_id: page.id, section_type: s.type, content_json: s.content, sort_order: i }));
  const { data: sections, error: sectionError } = rows.length
    ? await db.from("cms_sections").insert(rows).select("*")
    : { data: [], error: null };
  if (sectionError) throw sectionError;
  return { page, sections: sections ?? [] };
}

/** Creates a draft page with sections (service role). */
export async function createDraftPage(input: TestPage): Promise<string> {
  const id = (await insertPage(input)).page.id;
  await refreshPublicCms();
  return id;
}

/** Creates a page with sections and publishes a valid snapshot (service role). */
export async function publishTestPage(input: TestPage): Promise<string> {
  const { page, sections } = await insertPage(input);
  const built = buildPublishedContent(page, sections);
  if (!built.ok) throw new Error(`invalid test page: ${JSON.stringify(built.errors)}`);
  const { error } = await serviceClient()
    .from("cms_pages")
    .update({ status: "published", published_content: built.content, published_at: new Date().toISOString() })
    .eq("id", page.id);
  if (error) throw error;
  await refreshPublicCms();
  return page.id;
}
