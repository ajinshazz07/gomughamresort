"use server";

import { signInAllowed, TOO_MANY_ATTEMPTS } from "@/features/auth/services/attempt-limit";
import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { safeRedirectPath } from "@/shared/lib/safe-redirect";
import { loginSchema, type ActionResult, type LoginInput } from "@/features/auth/schemas/auth";
import { authErrorMessage } from "@/features/auth/services/auth-errors";

export async function loginAction(values: LoginInput, next: string | null): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(values);
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  if (!(await signInAllowed(parsed.data.email))) return { ok: false, error: TOO_MANY_ATTEMPTS };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { ok: false, error: authErrorMessage(error.code) };

  // Home by default; a page the guest was sent from (for example /book) still wins.
  redirect(safeRedirectPath(next, "/"));
}
