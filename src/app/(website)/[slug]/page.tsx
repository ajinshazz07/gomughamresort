import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { SectionRenderer } from "@/features/cms/components/website/sections/section-renderer";
import { metadataFor } from "@/features/cms/services/page-metadata";
import { getPublishedPage } from "@/features/cms/services/public-cms.service";

// The address decides between a page and a 404, so there is no useful shell to show first.
// Page data itself is cached (tag 'cms') and refreshed when an editor publishes.
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPublishedPage(slug);
  return page ? metadataFor(page, `/${slug}`) : {};
}

export default async function CmsPage({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  if (slug === "home") permanentRedirect("/");
  const page = await getPublishedPage(slug);
  if (!page) notFound();
  return <SectionRenderer content={page} />;
}
