import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/features/auth/components/auth-card";
import { FormMessage } from "@/shared/ui/form-message";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

const ERRORS: Record<string, string> = {
  link: "That link is invalid or has expired. Please try again.",
};

type SearchParams = Promise<{ next?: string; error?: string }>;

async function LinkError({ searchParams }: { searchParams: SearchParams }) {
  const { error } = await searchParams;
  return <FormMessage error={error ? ERRORS[error] : undefined} />;
}

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthCard
      title="Log in"
      description="Sign in to see and manage your bookings."
      footer={
        <>
          <Link href="/forgot-password" className="underline underline-offset-4">
            Forgot your password?
          </Link>
          <span>
            New here?{" "}
            <Link href="/register" className="underline underline-offset-4">
              Create an account
            </Link>
          </span>
        </>
      }
    >
      <div className="grid gap-4">
        <Suspense fallback={null}>
          <LinkError searchParams={searchParams} />
        </Suspense>
        <LoginForm />
      </div>
    </AuthCard>
  );
}
