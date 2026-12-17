import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SiteFooter } from "@/features/website/components/site-footer";
import { SiteHeader } from "@/features/website/components/site-header";
import { SectionRenderer } from "@/features/cms/components/website/sections/section-renderer";
import { SECTION_LABELS } from "@/features/cms/schemas/sections";
import { requirePagePermission } from "@/features/auth/services/session";
import { getPagePreview } from "@/features/cms/services/pages.service";

export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Preview({ params }: { params: PageProps<"/admin/preview/pages/[id]">["params"] }) {
  await requirePagePermission("cms.view");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const preview = await getPagePreview(id).catch(() => null);
  if (!preview) notFound();
  const base = {
    version: 1 as const,
    title: preview.title,
    seo: { title: preview.seoTitle, description: null, canonicalUrl: null, ogImageId: null, noIndex: true },
    nav: { show: false, order: 0 },
  };

  return (
    <>
      <div role="note" className="sticky top-0 z-50 bg-amber-300 px-6 py-2 text-center text-sm font-medium text-amber-950">
        Preview — not published. This is the current draft of “{preview.title}”.
      </div>
      <SiteHeader />
      <main className="flex-1">
        {preview.sections.length === 0 ? <p className="mx-auto max-w-3xl px-6 py-12 text-muted-foreground">This page has no sections yet.</p> : null}
        {preview.sections.map((s, i) =>
          s.content ? (
            <SectionRenderer key={s.id} content={{ ...base, sections: [{ id: s.id, type: s.type, content: s.content }] }} firstIsPageHeading={i === 0} />
          ) : (
            <div key={s.id} role="alert" className="mx-auto my-6 max-w-3xl rounded-lg border-2 border-destructive p-4 text-sm text-destructive">
              Section {i + 1} ({SECTION_LABELS[s.type]}) has errors: {s.errors.join(" ")}
            </div>
          ),
        )}
      </main>
      <SiteFooter />
    </>
  );
}

export default function PreviewPage({ params }: PageProps<"/admin/preview/pages/[id]">) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading preview…</p>}>
      <Preview params={params} />
    </Suspense>
  );
}
