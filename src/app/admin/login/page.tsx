import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { FormMessage } from "@/components/auth/form-message";
import { AdminLoginForm } from "./admin-login-form";

export const metadata: Metadata = { title: "Staff login", robots: { index: false, follow: false } };

type SearchParams = Promise<{ error?: string }>;

async function ForbiddenNotice({ searchParams }: { searchParams: SearchParams }) {
  const { error } = await searchParams;
  return <FormMessage error={error === "forbidden" ? "This account does not have admin access." : undefined} />;
}

export default function AdminLoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthCard title="Staff login" description="Kovalam Resort admin panel. Accounts are created by the resort admin.">
      <div className="grid gap-4">
        <Suspense fallback={null}>
          <ForbiddenNotice searchParams={searchParams} />
        </Suspense>
        <AdminLoginForm />
      </div>
    </AuthCard>
  );
}
