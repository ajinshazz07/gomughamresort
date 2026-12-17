import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthCard } from "@/features/auth/components/auth-card";
import { FormMessage } from "@/shared/ui/form-message";
import { canAccessAdminPanel } from "@/shared/lib/permissions/permissions";
import { getCurrentUser } from "@/features/auth/services/session";
import { AdminLoginForm } from "./admin-login-form";

export const metadata: Metadata = { title: "Staff login", robots: { index: false, follow: false } };

type SearchParams = Promise<{ error?: string }>;

/** Staff who are already signed in (e.g. after a reload) go straight to the panel instead of seeing the form. */
async function SignedInStaffRedirect() {
  const user = await getCurrentUser();
  if (user?.isActive && canAccessAdminPanel(user.permissions)) redirect("/admin/dashboard");
  return null;
}

async function ForbiddenNotice({ searchParams }: { searchParams: SearchParams }) {
  const { error } = await searchParams;
  return <FormMessage error={error === "forbidden" ? "This account does not have admin access." : undefined} />;
}

export default function AdminLoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthCard title="Staff login" description="Kovalam Resort admin panel. Accounts are created by the resort admin.">
      <div className="grid gap-4">
        <Suspense fallback={null}>
          <SignedInStaffRedirect />
        </Suspense>
        <Suspense fallback={null}>
          <ForbiddenNotice searchParams={searchParams} />
        </Suspense>
        <AdminLoginForm />
      </div>
    </AuthCard>
  );
}
