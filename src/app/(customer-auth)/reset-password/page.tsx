import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/features/auth/components/auth-card";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Set a new password" };

export default function ResetPasswordPage() {
  return (
    <AuthCard
      title="Set a new password"
      footer={
        <Link href="/forgot-password" className="underline underline-offset-4">
          Need a new link?
        </Link>
      }
    >
      <ResetPasswordForm />
    </AuthCard>
  );
}
