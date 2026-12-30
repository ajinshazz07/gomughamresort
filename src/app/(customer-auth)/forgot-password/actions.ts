"use server";

import { resetAllowed, TOO_MANY_ATTEMPTS } from "@/features/auth/services/attempt-limit";
import { createClient } from "@/server/supabase/server";
import { publicEnv } from "@/shared/lib/env";
import { forgotPasswordSchema, type ActionResult, type ForgotPasswordInput } from "@/features/auth/schemas/auth";

const SENT = "If an account exists for that email, we've sent a reset link.";

export async function forgotPasswordAction(values: ForgotPasswordInput): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse(values);
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  if (!(await resetAllowed(parsed.data.email))) return { ok: false, error: TOO_MANY_ATTEMPTS };
  const supabase = await createClient();
  // The result is ignored on purpose: the same message is shown whether or not the account exists.
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${publicEnv().NEXT_PUBLIC_SITE_URL}/auth/callback?next=/reset-password`,
  });
  return { ok: true, message: SENT };
}
