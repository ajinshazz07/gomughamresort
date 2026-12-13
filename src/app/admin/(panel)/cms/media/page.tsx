import type { Metadata } from "next";
import { Suspense } from "react";
import { MediaGrid } from "@/components/admin/cms/media-grid";
import { MediaUpload } from "@/components/admin/cms/media-upload";
import { requirePagePermission } from "@/services/auth/session";
import { listMedia } from "@/services/cms/media.service";

export const metadata: Metadata = { title: "Media" };

async function MediaLibrary() {
  await requirePagePermission("media.manage");
  const items = await listMedia();
  return (
    <div className="grid gap-6">
      <MediaUpload />
      <MediaGrid items={items} canManage />
    </div>
  );
}

export default function MediaPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading media…</p>}>
      <MediaLibrary />
    </Suspense>
  );
}
