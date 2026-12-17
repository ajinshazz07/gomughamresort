import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsForm } from "@/features/admin/components/settings-form";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { requirePagePermission } from "@/features/auth/services/session";
import { getSettings } from "@/features/admin/services/settings.service";

export const metadata: Metadata = { title: "Settings" };

async function Settings() {
  const user = await requirePagePermission("settings.view");
  const values = await getSettings();
  return <SettingsForm values={values} canEdit={hasPermission(user.permissions, "settings.manage")} />;
}

export default function SettingsPage() {
  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="text-sm text-muted-foreground">Contact details and times shown in the website footer.</p>
      </div>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading settings…</p>}>
        <Settings />
      </Suspense>
    </div>
  );
}
