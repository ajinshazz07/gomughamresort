import "server-only";
import { createClient } from "@/server/supabase/server";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { overbookedUpcomingCount } from "@/features/ota/services/staff-ota.service";
import type { ShellAlert } from "../components/admin-shell";

/** What the bell in the top bar shows: only the things this person is allowed to act on. */
export async function getAlerts(permissions: readonly string[]): Promise<ShellAlert[]> {
  const alerts: ShellAlert[] = [];
  if (hasPermission(permissions, "enquiries.view")) {
    const { count } = await (await createClient()).from("enquiries").select("id", { count: "exact", head: true }).eq("status", "new");
    alerts.push({ label: "New enquiries", href: "/admin/enquiries", count: count ?? 0 });
  }
  if (hasPermission(permissions, "ota.view")) {
    alerts.push({ label: "Overbooked stays need attention", href: "/admin/ota?view=attention", count: await overbookedUpcomingCount() });
  }
  return alerts;
}
