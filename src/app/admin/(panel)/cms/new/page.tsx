import type { Metadata } from "next";
import { Suspense } from "react";
import { NewPageForm } from "@/features/cms/components/admin/new-page-form";
import { requirePagePermission } from "@/features/auth/services/session";

export const metadata: Metadata = { title: "New page" };

async function Guarded() {
  await requirePagePermission("cms.edit");
  return <NewPageForm />;
}

export default function NewPagePage() {
  return (
    <div className="grid gap-4">
      <h2 className="text-lg font-semibold">New page</h2>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <Guarded />
      </Suspense>
    </div>
  );
}
