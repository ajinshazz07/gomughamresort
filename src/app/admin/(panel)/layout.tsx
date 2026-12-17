import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { requireAdminPanel } from "@/features/auth/services/session";
import { AdminSidebar } from "@/features/admin/components/admin-sidebar";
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
  return (
    <div className="grid min-h-screen md:grid-cols-[220px_1fr]">
      <aside className="border-b p-4 md:border-r md:border-b-0">
        <p className="mb-4 px-3 font-semibold">Kovalam Resort</p>
        <AdminSidebar permissions={user.permissions} />
      </aside>
      <div className="flex flex-col">
        <header className="flex items-center justify-end gap-3 border-b px-6 py-3 text-sm">
          <span className="font-medium">{user.fullName ?? user.email}</span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{ROLE_LABELS[user.role] ?? user.role}</span>
          <form action={signOut.bind(null, "/admin/login")}>
            <Button type="submit" variant="outline" size="sm">
              Sign out
            </Button>
          </form>
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}

export default function AdminPanelLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading admin panel…</p>}>
      <AdminFrame>{children}</AdminFrame>
    </Suspense>
  );
}
