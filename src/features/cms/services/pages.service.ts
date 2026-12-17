import "server-only";
import { createClient } from "@/server/supabase/server";
import { UserFacingError } from "@/shared/lib/action-error";
import { newPageSchema, pageMetaSchema, type NewPageInput, type PageMetaInput } from "@/features/cms/lib/page-meta";
import { defaultSectionContent, parseSectionContent, SECTION_TYPES, type SectionType } from "@/features/cms/schemas/sections";
import { buildPublishedContent } from "@/features/cms/lib/publish";
import { requirePermission } from "@/features/auth/services/session";
import { logAdminAction } from "@/server/audit/audit.service";
import type { Json } from "@/types/database";

export type PageStatus = "draft" | "published";

export type PageListItem = {
  id: string;
  title: string;
  slug: string;
  status: PageStatus;
  hasUnpublishedChanges: boolean;
  updatedAt: string;
};

export type EditorSection = { id: string; type: SectionType; content: Record<string, unknown>; sortOrder: number };

export type EditorPage = {
  id: string;
  title: string;
  slug: string;
  status: PageStatus;
  seoTitle: string;
  seoDescription: string;
  canonicalUrl: string;
  ogImageId: string;
  noIndex: boolean;
  showInNav: boolean;
  navOrder: number;
  publishedAt: string | null;
  updatedAt: string;
  hasUnpublishedChanges: boolean;
  sections: EditorSection[];
};

const UNIQUE_VIOLATION = "23505";

function unpublishedChanges(p: { status: string; updated_at: string; published_at: string | null }) {
  return p.status === "published" && p.published_at !== null && new Date(p.updated_at) > new Date(p.published_at);
}

/** Marks the page as edited (updated_at via trigger) by the current user. */
async function touchPage(pageId: string, userId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("cms_pages").update({ updated_by: userId }).eq("id", pageId);
  if (error) throw error;
}

async function sectionPageId(sectionId: string): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase.from("cms_sections").select("page_id").eq("id", sectionId).maybeSingle();
  if (!data) throw new UserFacingError("That section no longer exists.");
  return data.page_id;
}

export async function listPages(): Promise<PageListItem[]> {
  await requirePermission("cms.view");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cms_pages")
    .select("id, title, slug, status, updated_at, published_at")
    .order("title");
  if (error) throw error;
  return data.map((p) => ({
    id: p.id,
    title: p.title,
    slug: p.slug,
    status: p.status as PageStatus,
    hasUnpublishedChanges: unpublishedChanges(p),
    updatedAt: p.updated_at,
  }));
}

export async function createPage(input: NewPageInput): Promise<{ id: string }> {
  const user = await requirePermission("cms.edit");
  const parsed = newPageSchema.parse(input);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cms_pages")
    .insert({ title: parsed.title, slug: parsed.slug, created_by: user.id, updated_by: user.id })
    .select("id")
    .single();
  if (error?.code === UNIQUE_VIOLATION) throw new UserFacingError("Another page already uses that address.");
  if (error || !data) throw error ?? new Error("page insert failed");
  return { id: data.id };
}

export async function getPageForEditor(id: string): Promise<EditorPage | null> {
  await requirePermission("cms.view");
  const supabase = await createClient();
  const [{ data: page }, { data: sections }] = await Promise.all([
    supabase.from("cms_pages").select("*").eq("id", id).maybeSingle(),
    supabase.from("cms_sections").select("id, section_type, content_json, sort_order").eq("page_id", id).order("sort_order").order("created_at"),
  ]);
  if (!page) return null;
  return {
    id: page.id,
    title: page.title,
    slug: page.slug,
    status: page.status as PageStatus,
    seoTitle: page.seo_title ?? "",
    seoDescription: page.seo_description ?? "",
    canonicalUrl: page.canonical_url ?? "",
    ogImageId: page.og_image_id ?? "",
    noIndex: page.no_index,
    showInNav: page.show_in_nav,
    navOrder: page.nav_order,
    publishedAt: page.published_at,
    updatedAt: page.updated_at,
    hasUnpublishedChanges: unpublishedChanges(page),
    sections: (sections ?? [])
      .filter((s) => (SECTION_TYPES as readonly string[]).includes(s.section_type))
      .map((s) => ({
        id: s.id,
        type: s.section_type as SectionType,
        content: (s.content_json ?? {}) as Record<string, unknown>,
        sortOrder: s.sort_order,
      })),
  };
}

export async function updatePageMeta(id: string, input: PageMetaInput): Promise<void> {
  const user = await requirePermission("cms.edit");
  const meta = pageMetaSchema.parse(input);
  const supabase = await createClient();
  const { data: current } = await supabase.from("cms_pages").select("slug, status").eq("id", id).maybeSingle();
  if (!current) throw new UserFacingError("That page no longer exists.");
  if (current.status === "published" && current.slug !== meta.slug) {
    throw new UserFacingError("Unpublish this page before changing its address.");
  }
  const { error } = await supabase
    .from("cms_pages")
    .update({
      title: meta.title,
      slug: meta.slug,
      seo_title: meta.seoTitle,
      seo_description: meta.seoDescription,
      canonical_url: meta.canonicalUrl,
      og_image_id: meta.ogImageId,
      no_index: meta.noIndex,
      show_in_nav: meta.showInNav,
      nav_order: meta.navOrder,
      updated_by: user.id,
    })
    .eq("id", id);
  if (error?.code === UNIQUE_VIOLATION) throw new UserFacingError("Another page already uses that address.");
  if (error) throw error;
}

export async function addSection(pageId: string, type: SectionType): Promise<{ id: string }> {
  const user = await requirePermission("cms.edit");
  if (!SECTION_TYPES.includes(type)) throw new UserFacingError("Choose a section type.");
  const supabase = await createClient();
  const { data: last } = await supabase
    .from("cms_sections")
    .select("sort_order")
    .eq("page_id", pageId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await supabase
    .from("cms_sections")
    .insert({ page_id: pageId, section_type: type, content_json: defaultSectionContent(type) as { [key: string]: Json }, sort_order: (last?.sort_order ?? -1) + 1 })
    .select("id")
    .single();
  if (error || !data) throw error ?? new Error("section insert failed");
  await touchPage(pageId, user.id);
  return { id: data.id };
}

/** Validates and saves a section's draft content. Returns field errors keyed by path. */
export async function updateSection(
  sectionId: string,
  content: unknown,
): Promise<{ ok: true } | { ok: false; errors: string[] }> {
  const user = await requirePermission("cms.edit");
  const supabase = await createClient();
  const { data: section } = await supabase.from("cms_sections").select("page_id, section_type").eq("id", sectionId).maybeSingle();
  if (!section) throw new UserFacingError("That section no longer exists.");
  const type = section.section_type as SectionType;
  const result = parseSectionContent(type, content);
  if (!result.ok) return { ok: false, errors: result.errors };
  const { error } = await supabase.from("cms_sections").update({ content_json: result.data as { [key: string]: Json } }).eq("id", sectionId);
  if (error) throw error;
  await touchPage(section.page_id, user.id);
  return { ok: true };
}

export async function moveSection(sectionId: string, direction: "up" | "down"): Promise<void> {
  const user = await requirePermission("cms.edit");
  const pageId = await sectionPageId(sectionId);
  const supabase = await createClient();
  const { data: sections, error } = await supabase
    .from("cms_sections")
    .select("id, sort_order")
    .eq("page_id", pageId)
    .order("sort_order")
    .order("created_at");
  if (error) throw error;
  const index = sections.findIndex((s) => s.id === sectionId);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= sections.length) return;
  // Renumber 0..n so ties from older data can't block a swap.
  const order = sections.map((s) => s.id);
  [order[index], order[target]] = [order[target], order[index]];
  for (const [i, id] of order.entries()) {
    const { error: updateError } = await supabase.from("cms_sections").update({ sort_order: i }).eq("id", id);
    if (updateError) throw updateError;
  }
  await touchPage(pageId, user.id);
}

export async function deleteSection(sectionId: string): Promise<void> {
  const user = await requirePermission("cms.edit");
  const pageId = await sectionPageId(sectionId);
  const supabase = await createClient();
  const { error } = await supabase.from("cms_sections").delete().eq("id", sectionId);
  if (error) throw error;
  await touchPage(pageId, user.id);
}

export async function deletePage(id: string): Promise<void> {
  await requirePermission("cms.publish");
  const supabase = await createClient();
  const { data: page } = await supabase.from("cms_pages").select("status").eq("id", id).maybeSingle();
  if (!page) throw new UserFacingError("That page no longer exists.");
  if (page.status !== "draft") throw new UserFacingError("Unpublish this page before deleting it.");
  const { error } = await supabase.from("cms_pages").delete().eq("id", id);
  if (error) throw error;
}

// ---------------------------------------------------------------- publishing

export type PublishFailure = { position: number; messages: string[] };

async function loadForSnapshot(id: string) {
  const supabase = await createClient();
  const [{ data: page }, { data: sections, error }] = await Promise.all([
    supabase.from("cms_pages").select("id, title, slug, seo_title, seo_description, canonical_url, og_image_id, no_index, show_in_nav, nav_order").eq("id", id).maybeSingle(),
    supabase.from("cms_sections").select("id, section_type, content_json, sort_order").eq("page_id", id),
  ]);
  if (error) throw error;
  if (!page) throw new UserFacingError("That page no longer exists.");
  return { page, sections: sections ?? [] };
}

/** Validates the draft and publishes a frozen snapshot of it. */
export async function publishPage(id: string): Promise<{ ok: true } | { ok: false; errors: PublishFailure[] }> {
  const user = await requirePermission("cms.publish");
  const { page, sections } = await loadForSnapshot(id);
  const built = buildPublishedContent(page, sections);
  if (!built.ok) return { ok: false, errors: built.errors.map(({ position, messages }) => ({ position, messages })) };

  const supabase = await createClient();
  const { error } = await supabase
    .from("cms_pages")
    .update({
      status: "published",
      published_content: built.content as unknown as { [key: string]: Json },
      published_at: new Date().toISOString(), // replaced by database time in the trigger
      updated_by: user.id,
    })
    .eq("id", id);
  if (error) throw error;
  await logAdminAction({ actorId: user.id, action: "cms.page_published", entityType: "cms_page", entityId: id, metadata: { slug: page.slug } });
  return { ok: true };
}

export async function unpublishPage(id: string): Promise<void> {
  const user = await requirePermission("cms.publish");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cms_pages")
    .update({ status: "draft", published_content: null, published_at: null, updated_by: user.id })
    .eq("id", id)
    .select("slug");
  if (error) throw error;
  if (!data.length) throw new UserFacingError("That page no longer exists.");
  await logAdminAction({ actorId: user.id, action: "cms.page_unpublished", entityType: "cms_page", entityId: id, metadata: { slug: data[0].slug } });
}

export type PreviewSection = { id: string; type: SectionType; content: Record<string, unknown> | null; errors: string[] };

/** The current draft as it would look, including sections that would block publishing. */
export async function getPagePreview(id: string): Promise<{ title: string; seoTitle: string; sections: PreviewSection[] }> {
  await requirePermission("cms.view");
  const { page, sections } = await loadForSnapshot(id);
  const ordered = [...sections].sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
  return {
    title: page.title,
    seoTitle: page.seo_title || page.title,
    sections: ordered
      .filter((s) => (SECTION_TYPES as readonly string[]).includes(s.section_type))
      .map((s) => {
        const type = s.section_type as SectionType;
        const parsed = parseSectionContent(type, s.content_json);
        return parsed.ok ? { id: s.id, type, content: parsed.data, errors: [] } : { id: s.id, type, content: null, errors: parsed.errors };
      }),
  };
}
