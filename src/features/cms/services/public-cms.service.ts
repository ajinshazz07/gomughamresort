import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/server/supabase/public";
import { mediaPublicUrl, type MediaItem } from "@/shared/lib/media-url";
import type { PublishedContent } from "@/features/cms/lib/publish";
import { SETTING_KEYS, type SettingKey } from "@/features/admin/schemas/settings";

/*
 * Public reads for the website. Everything here is cached and tagged 'cms';
 * admin actions call updateTag('cms') after a change so visitors see it right away.
 * Only published data is reachable: the anon role cannot read drafts (RLS + column grants).
 */

export async function getPublishedPage(slug: string): Promise<PublishedContent | null> {
  "use cache";
  cacheTag("cms");
  cacheLife("days");
  const { data } = await createPublicClient()
    .from("cms_pages")
    .select("published_content")
    .eq("slug", slug)
    .maybeSingle();
  return (data?.published_content as PublishedContent | null) ?? null;
}

export async function getNavPages(): Promise<{ slug: string; title: string }[]> {
  "use cache";
  cacheTag("cms");
  cacheLife("days");
  const { data } = await createPublicClient().from("cms_pages").select("slug, published_content");
  return (data ?? [])
    .map((p) => ({ slug: p.slug, content: p.published_content as PublishedContent | null }))
    .filter((p) => p.slug !== "home" && p.content?.nav?.show)
    .sort((a, b) => a.content!.nav.order - b.content!.nav.order || a.slug.localeCompare(b.slug))
    .map((p) => ({ slug: p.slug, title: p.content!.title }));
}

export async function getPublishedSlugs(): Promise<{ slug: string; publishedAt: string; noIndex: boolean }[]> {
  "use cache";
  cacheTag("cms");
  cacheLife("days");
  const { data } = await createPublicClient().from("cms_pages").select("slug, published_at, published_content");
  return (data ?? []).map((p) => ({
    slug: p.slug,
    publishedAt: p.published_at ?? new Date(0).toISOString(),
    noIndex: Boolean((p.published_content as PublishedContent | null)?.seo.noIndex),
  }));
}

export async function getPublicSettings(): Promise<Record<SettingKey, string>> {
  "use cache";
  cacheTag("cms");
  cacheLife("days");
  const { data } = await createPublicClient().from("site_settings").select("setting_key, setting_value");
  const settings = Object.fromEntries(SETTING_KEYS.map((k) => [k, ""])) as Record<SettingKey, string>;
  for (const row of data ?? []) {
    if ((SETTING_KEYS as readonly string[]).includes(row.setting_key)) {
      settings[row.setting_key as SettingKey] = row.setting_value;
    }
  }
  return settings;
}

export type PublicFacility = { id: string; name: string; description: string; icon: string; image: MediaItem | null };

export async function getPublishedFacilities(): Promise<PublicFacility[]> {
  "use cache";
  cacheTag("cms");
  cacheLife("days");
  const { data } = await createPublicClient()
    .from("facilities")
    .select("id, name, description, icon, image_id, sort_order")
    .eq("is_published", true)
    .order("sort_order")
    .order("name");
  const rows = data ?? [];
  const media = await getMediaByIds(rows.map((r) => r.image_id).filter((id): id is string => Boolean(id)));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    icon: r.icon,
    image: r.image_id ? (media[r.image_id] ?? null) : null,
  }));
}

export async function getMediaByIds(ids: string[]): Promise<Record<string, MediaItem>> {
  "use cache";
  cacheTag("cms");
  cacheLife("days");
  const unique = [...new Set(ids)].sort();
  if (!unique.length) return {};
  const { data } = await createPublicClient()
    .from("media_library")
    .select("id, storage_path, alt_text, width, height")
    .in("id", unique);
  return Object.fromEntries(
    (data ?? []).map((m) => [
      m.id,
      { id: m.id, url: mediaPublicUrl(m.storage_path), alt: m.alt_text, width: m.width, height: m.height },
    ]),
  );
}
