import type { Metadata } from "next";
import { Suspense } from "react";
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

export default function AdminDashboardPage() {
  return (
    <div className="grid gap-2">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <Welcome />
      </Suspense>
    </div>
  );
}
