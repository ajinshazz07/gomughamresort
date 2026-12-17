"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { resetPasswordSchema, type ActionResult, type ResetPasswordInput } from "@/features/auth/schemas/auth";
import { authErrorMessage } from "@/features/auth/services/auth-errors";

export async function resetPasswordAction(values: ResetPasswordInput): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(values);
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Your reset link has expired. Please request a new one." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { ok: false, error: authErrorMessage(error.code) };

  redirect("/my-bookings");
}
