import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";
import { getPublishedSlugs } from "@/services/cms/public-cms.service";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = publicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const pages = await getPublishedSlugs();
  const entries = pages
    .filter((p) => !p.noIndex)
    .map((p) => ({ url: p.slug === "home" ? `${base}/` : `${base}/${p.slug}`, lastModified: p.publishedAt }));
  if (!entries.some((e) => e.url === `${base}/`)) entries.unshift({ url: `${base}/`, lastModified: new Date(0).toISOString() });
  return entries;
}
