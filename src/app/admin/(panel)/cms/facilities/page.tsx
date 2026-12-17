import type { Metadata } from "next";
import { Suspense } from "react";
import { FacilityList } from "@/features/cms/components/admin/facility-list";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { requirePagePermission } from "@/features/auth/services/session";
import { listFacilities } from "@/features/cms/services/facilities.service";
import { listMedia } from "@/features/cms/services/media.service";

export const metadata: Metadata = { title: "Facilities" };

async function Facilities() {
  const user = await requirePagePermission("cms.view");
  const [facilities, media] = await Promise.all([listFacilities(), listMedia()]);
  return (
    <FacilityList
      facilities={facilities}
      media={media}
      canEdit={hasPermission(user.permissions, "cms.edit")}
      canPublish={hasPermission(user.permissions, "cms.publish")}
    />
  );
}

export default function FacilitiesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading facilities…</p>}>
      <Facilities />
    </Suspense>
  );
}
