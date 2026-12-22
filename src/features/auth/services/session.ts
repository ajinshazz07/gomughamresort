import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { canAccessAdminPanel, hasPermission, type Permission } from "@/shared/lib/permissions/permissions";
import type { Database } from "@/types/database";

export type AppRole = Database["public"]["Enums"]["app_role"];

export type CurrentUser = {
  id: string;
  email: string;
  role: AppRole;
  fullName: string | null;
  phone: string | null;
  createdAt: string;
  isActive: boolean;
  permissions: Permission[];
};

export class ForbiddenError extends Error {
  constructor(public readonly permission: Permission) {
    super(`Missing permission: ${permission}`);
    this.name = "ForbiddenError";
  }
}

/** The signed-in user with role and permissions, or null. One lookup per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: permissions }] = await Promise.all([
    supabase.from("profiles").select("full_name, phone, created_at, role, is_active").eq("id", user.id).single(),
    supabase.rpc("get_my_permissions"),
  ]);
  if (!profile) return null;

  return {
    id: user.id,
    email: user.email ?? "",
    role: profile.role,
    fullName: profile.full_name,
    phone: profile.phone,
    createdAt: profile.created_at,
    isActive: profile.is_active,
    permissions: (permissions ?? []) as Permission[],
  };
});

export async function requireCustomer(nextPath: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return user;
}

export async function requireAdminPanel(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  if (!user.isActive || !canAccessAdminPanel(user.permissions)) redirect("/admin/login?error=forbidden");
  return user;
}

export async function requirePermission(p: Permission): Promise<CurrentUser> {
  const user = await requireAdminPanel();
  if (!hasPermission(user.permissions, p)) throw new ForbiddenError(p);
  return user;
}

/** For admin pages: without the permission, send the user to the dashboard with a notice. */
export async function requirePagePermission(p: Permission): Promise<CurrentUser> {
  const user = await requireAdminPanel();
  if (!hasPermission(user.permissions, p)) redirect("/admin/dashboard?error=forbidden");
  return user;
}
