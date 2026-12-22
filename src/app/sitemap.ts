import type { MetadataRoute } from "next";
import { publicEnv } from "@/shared/lib/env";
import { OCCASION_PAGES } from "@/features/website/occasions/content";
import { getPublishedSlugs } from "@/features/cms/services/public-cms.service";
import { getPublicRoomTypes } from "@/features/rooms/services/public-rooms.service";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const pages = await getPublishedSlugs();
  const entries: MetadataRoute.Sitemap = pages
    .filter((p) => !p.noIndex)
    .map((p) => ({ url: p.slug === "home" ? `${base}/` : `${base}/${p.slug}`, lastModified: p.publishedAt }));
  if (!entries.some((e) => e.url === `${base}/`)) entries.unshift({ url: `${base}/`, lastModified: new Date(0).toISOString() });
  const roomTypes = await getPublicRoomTypes();
  entries.push(...OCCASION_PAGES.map((o) => ({ url: `${base}/occasions/${o.slug}` })));
  entries.push({ url: `${base}/rooms` }, ...roomTypes.map((t) => ({ url: `${base}/rooms/${t.slug}` })));
  return entries;
}
