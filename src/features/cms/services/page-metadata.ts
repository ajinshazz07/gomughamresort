import type { Metadata } from "next";
import type { PublishedContent } from "@/features/cms/lib/publish";
import { getMediaByIds } from "@/features/cms/services/public-cms.service";

/** Builds Next.js metadata from a published page's SEO snapshot. */
export async function metadataFor(content: PublishedContent, path: string): Promise<Metadata> {
  const { seo } = content;
  const og = seo.ogImageId ? (await getMediaByIds([seo.ogImageId]))[seo.ogImageId] : undefined;
  return {
    title: { absolute: seo.title },
    description: seo.description ?? undefined,
    alternates: { canonical: seo.canonicalUrl ?? path },
    openGraph: {
      title: seo.title,
      description: seo.description ?? undefined,
      url: path,
      images: og ? [{ url: og.url, alt: og.alt, width: og.width ?? undefined, height: og.height ?? undefined }] : undefined,
    },
    robots: seo.noIndex ? { index: false, follow: true } : undefined,
  };
}
