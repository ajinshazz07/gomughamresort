"use server";

import { signUpAllowed, TOO_MANY_ATTEMPTS } from "@/features/auth/services/attempt-limit";
import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { publicEnv } from "@/shared/lib/env";
import { registerSchema, type ActionResult, type RegisterInput } from "@/features/auth/schemas/auth";
import { authErrorMessage } from "@/features/auth/services/auth-errors";

export async function registerAction(values: RegisterInput): Promise<ActionResult> {
  const parsed = registerSchema.safeParse(values);
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }
  const { fullName, email, phone, password } = parsed.data;

  if (!(await signUpAllowed())) return { ok: false, error: TOO_MANY_ATTEMPTS };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // Only name and phone: the role is always set to customer by the database.
      data: { full_name: fullName, phone: phone || null },
      emailRedirectTo: `${publicEnv().NEXT_PUBLIC_SITE_URL}/auth/callback?next=/my-bookings`,
    },
  });
  if (error) return { ok: false, error: authErrorMessage(error.code) };

  // With email confirmation on (hosted projects), there is no session until the link is clicked.
  if (!data.session) {
    return { ok: true, message: "Check your email and click the link to confirm your account." };
  }
  redirect("/my-bookings");
}
