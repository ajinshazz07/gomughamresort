import type { Metadata } from "next";
import Link from "next/link";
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
        <ol className="mt-3 list-decimal pl-5 text-sm text-muted-foreground">
          <li>Find the spot you want to change below. The photo shown is what visitors see now.</li>
          <li>Press “Choose image”, then click a photo from the library, or upload a new one.</li>
          <li>That’s it: it is saved and live at once. “Use the original photo” undoes it.</li>
        </ol>
        <p className="mt-3 text-sm text-muted-foreground">To delete photos you no longer need, press Delete under them in the library list, or open the <Link href="/admin/cms/media" className="underline underline-offset-4">full photo library</Link>. A photo that is still showing on the website can’t be deleted until you change that spot.</p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading photos…</p>}>
        <SiteImages />
      </Suspense>
    </div>
  );
}
