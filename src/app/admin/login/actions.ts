"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { canAccessAdminPanel } from "@/shared/lib/permissions/permissions";
import { loginSchema, type ActionResult, type LoginInput } from "@/features/auth/schemas/auth";
import { authErrorMessage } from "@/features/auth/services/auth-errors";

const NO_ADMIN_ACCESS = "This account does not have admin access.";

export async function adminLoginAction(values: LoginInput): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(values);
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { ok: false, error: authErrorMessage(error.code) };

  // get_my_permissions() is empty for customers and for deactivated staff.
  const { data: permissions } = await supabase.rpc("get_my_permissions");
  if (!canAccessAdminPanel(permissions ?? [])) {
    await supabase.auth.signOut();
    return { ok: false, error: NO_ADMIN_ACCESS };
  }

  redirect("/admin/dashboard");
}
