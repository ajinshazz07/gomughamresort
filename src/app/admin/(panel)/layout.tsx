import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { requireAdminPanel } from "@/features/auth/services/session";
import { AdminShell } from "@/features/admin/components/admin-shell";
import { NAV_SECTIONS } from "@/features/admin/lib/nav";
import { getAlerts } from "@/features/admin/services/alerts.service";
import { getNotifications } from "@/features/admin/services/notifications.service";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { signOut } from "@/app/actions/sign-out";
import { Button } from "@/shared/ui/button";

export const metadata: Metadata = { robots: { index: false, follow: false } };

const ROLE_LABELS: Record<string, string> = {
  admin: "admin",
  manager: "manager",
  editor: "editor",
  front_desk: "front desk",
  customer: "customer",
};

/** Children render only after the admin-panel check passes. */
async function AdminFrame({ children }: { children: ReactNode }) {
  const user = await requireAdminPanel();
  const items = NAV_SECTIONS.filter((s) => hasPermission(user.permissions, s.permission)).map(({ label, href, icon }) => ({ label, href, icon }));
  const [alerts, notifications] = await Promise.all([getAlerts(user.permissions), getNotifications()]);
  return (
    <AdminShell
      items={items}
      user={{ name: user.fullName ?? user.email, email: user.email, role: ROLE_LABELS[user.role] ?? user.role }}
      canSearch={hasPermission(user.permissions, "bookings.view")}
      alerts={alerts}
      notifications={notifications}
      signOut={
        <form action={signOut.bind(null, "/admin/login")}>
          <Button type="submit" variant="outline" size="sm">
            Sign out
          </Button>
        </form>
      }
    >
      {children}
    </AdminShell>
  );
}

export default function AdminPanelLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading admin panel…</p>}>
      <AdminFrame>{children}</AdminFrame>
    </Suspense>
  );
}
