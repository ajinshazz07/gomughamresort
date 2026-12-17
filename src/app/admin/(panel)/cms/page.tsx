import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/shared/ui/button";
import { StatusBadge } from "@/features/cms/components/admin/status-badge";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { requirePagePermission } from "@/features/auth/services/session";
import { listPages } from "@/features/cms/services/pages.service";

export const metadata: Metadata = { title: "Pages" };

async function PagesTable() {
  const user = await requirePagePermission("cms.view");
  const pages = await listPages();
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">Pages</h2>
        {hasPermission(user.permissions, "cms.edit") ? (
          <Link href="/admin/cms/new" className={buttonVariants()}>
            New page
          </Link>
        ) : null}
      </div>
      {pages.length ? (
        <div className="relative overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-4 py-2 font-medium">Title</th>
                <th className="px-4 py-2 font-medium">Address</th>
                <th className="px-4 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {pages.map((p) => (
                <tr key={p.id} className="border-t">
                  <td className="px-4 py-2">
                    <Link href={`/admin/cms/pages/${p.id}`} className="font-medium underline-offset-4 hover:underline">
                      {p.title}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">{p.slug === "home" ? "/ (home)" : `/${p.slug}`}</td>
                  <td className="px-4 py-2">
                    <StatusBadge status={p.status} hasUnpublishedChanges={p.hasUnpublishedChanges} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No pages yet. Create a page with the address “home” to set the home page.</p>
      )}
    </div>
  );
}

export default function CmsPagesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading pages…</p>}>
      <PagesTable />
    </Suspense>
  );
}
