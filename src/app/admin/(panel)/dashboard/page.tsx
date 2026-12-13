import type { Metadata } from "next";
import { Suspense } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { requirePermission } from "@/services/auth/session";

export const metadata: Metadata = { title: "Dashboard" };

async function Welcome() {
  const user = await requirePermission("dashboard.view");
  return (
    <p className="text-muted-foreground">
      Welcome, {user.fullName ?? user.email}. Rooms, rates, bookings and reports will appear here as each phase is built.
    </p>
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
