import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PublishBar } from "@/features/cms/components/admin/publish-bar";
import { UnsavedSectionsProvider } from "@/features/cms/components/admin/unsaved-context";
import { PageSettingsForm } from "@/features/cms/components/admin/page-settings-form";
import { SectionList } from "@/features/cms/components/admin/section-list";
import { StatusBadge } from "@/features/cms/components/admin/status-badge";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { requirePagePermission } from "@/features/auth/services/session";
import { listMedia } from "@/features/cms/services/media.service";
import { getPageForEditor } from "@/features/cms/services/pages.service";
import { listRoomTypes } from "@/features/rooms/services/room-types.service";

export const metadata: Metadata = { title: "Edit page" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Editor({
  params,
}: {
  params: PageProps<"/admin/cms/pages/[id]">["params"];
}) {
  const user = await requirePagePermission("cms.view");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [page, media, roomTypes] = await Promise.all([
    getPageForEditor(id),
    listMedia(),
    hasPermission(user.permissions, "rooms.view") ? listRoomTypes() : Promise.resolve([]),
  ]);
  if (!page) notFound();
  const canEdit = hasPermission(user.permissions, "cms.edit");

  return (
    <UnsavedSectionsProvider>
      <div className="grid gap-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold">{page.title}</h2>
          <span className="text-sm text-muted-foreground">
            {page.slug === "home" ? "/" : `/${page.slug}`}
          </span>
          <StatusBadge
            status={page.status}
            hasUnpublishedChanges={page.hasUnpublishedChanges}
          />
        </div>
        <PublishBar
          pageId={page.id}
          status={page.status}
          publishedAt={page.publishedAt}
          canPublish={hasPermission(user.permissions, "cms.publish")}
        />
        <PageSettingsForm
          pageId={page.id}
          canEdit={canEdit}
          media={media}
          defaults={{
            title: page.title,
            slug: page.slug,
            seoTitle: page.seoTitle,
            seoDescription: page.seoDescription,
            canonicalUrl: page.canonicalUrl,
            ogImageId: page.ogImageId,
            noIndex: page.noIndex,
            showInNav: page.showInNav,
            navOrder: page.navOrder,
          }}
        />
        <SectionList
          pageId={page.id}
          sections={page.sections}
          media={media}
          roomTypes={roomTypes.map((t) => ({ id: t.id, name: t.name, active: t.active }))}
          canEdit={canEdit}
        />
      </div>
    </UnsavedSectionsProvider>
  );
}

export default function EditPagePage({
  params,
}: PageProps<"/admin/cms/pages/[id]">) {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">Loading page…</p>}
    >
      <Editor params={params} />
    </Suspense>
  );
}
