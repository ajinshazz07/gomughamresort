import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteImagesEditor } from "@/features/cms/components/admin/site-images-editor";
import { requirePagePermission } from "@/features/auth/services/session";
import { listMedia } from "@/features/cms/services/media.service";
import { getChosenSiteImages } from "@/features/cms/services/site-images-admin.service";

export const metadata: Metadata = { title: "Site images" };

async function SiteImages() {
  await requirePagePermission("media.manage");
  const [media, chosen] = await Promise.all([listMedia(), getChosenSiteImages()]);
  return <SiteImagesEditor media={media} chosen={chosen} />;
}

export default function SiteImagesPage() {
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Site images</h1>
        <p className="text-sm text-muted-foreground">Replace the photos on the home page. Choose a photo from the library or upload a new one; the change is live straight away. Text is not changed here.</p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading photos…</p>}>
        <SiteImages />
      </Suspense>
    </div>
  );
}
