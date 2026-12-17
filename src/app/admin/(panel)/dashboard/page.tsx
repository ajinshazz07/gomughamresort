import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { requirePermission } from "@/features/auth/services/session";
import { overbookedUpcomingCount } from "@/features/ota/services/staff-ota.service";

export const metadata: Metadata = { title: "Dashboard" };

async function Welcome() {
  const user = await requirePermission("dashboard.view");
  const overbooked = hasPermission(user.permissions, "ota.view") ? await overbookedUpcomingCount() : null;
  return (
    <div className="grid gap-3">
      <p className="text-muted-foreground">
        Welcome, {user.fullName ?? user.email}. Rooms, rates, bookings and reports will appear here as each phase is built.
      </p>
      {overbooked !== null ? (
        <Link
          href="/admin/ota?view=attention"
          className={overbooked > 0 ? "font-medium text-destructive underline underline-offset-4" : "underline underline-offset-4"}
        >
          Overbooked upcoming stays: {overbooked}
        </Link>
      ) : null}
    </div>
  );
}

async function ForbiddenNotice({ searchParams }: { searchParams: PageProps<"/admin/dashboard">["searchParams"] }) {
  const { error } = await searchParams;
  if (error !== "forbidden") return null;
  return (
    <Alert variant="destructive" role="alert">
      <AlertDescription>You don&apos;t have access to that section.</AlertDescription>
    </Alert>
  );
}

export default function AdminDashboardPage({ searchParams }: PageProps<"/admin/dashboard">) {
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <Suspense fallback={null}>
        <ForbiddenNotice searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Welcome />
      </Suspense>
    </div>
  );
}
