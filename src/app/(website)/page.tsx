import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/shared/ui/button";
import { SectionRenderer } from "@/features/cms/components/website/sections/section-renderer";
import { metadataFor } from "@/features/cms/services/page-metadata";
import { getPublicSettings, getPublishedPage } from "@/features/cms/services/public-cms.service";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublishedPage("home");
  if (page) return metadataFor(page, "/");
  return {};
}

export default async function HomePage() {
  const page = await getPublishedPage("home");
  if (page) return <SectionRenderer content={page} />;

  // Shown until an editor publishes a page with the address "home".
  const settings = await getPublicSettings();
  return (
    <section className="mx-auto flex max-w-3xl flex-col items-center gap-6 px-6 py-24 text-center">
      <h1 className="text-4xl font-semibold tracking-tight">{settings.resort_name || "Kovalam Resort"}</h1>
      <p className="text-muted-foreground">{settings.tagline || "Beachside stays in Kovalam, Kerala. Online booking is coming soon."}</p>
      <div className="flex gap-3">
        <Link href="/register" className={buttonVariants({ size: "lg" })}>
          Create account
        </Link>
      </div>
    </section>
  );
}
