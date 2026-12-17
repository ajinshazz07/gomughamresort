import "server-only";
import { createClient } from "@/server/supabase/server";
import { requirePermission, type AppRole } from "@/features/auth/services/session";

/**
 * Staff management. Updates run as the signed-in admin (not the service role), so RLS and the
 * protect_profile_role trigger enforce staff.manage, self-change and last-admin rules, and the
 * audit trigger records this admin as the actor.
 */
export async function changeStaffRole(targetId: string, role: AppRole): Promise<void> {
  const actor = await requirePermission("staff.manage");
  if (targetId === actor.id) throw new Error("You cannot change your own role.");
  await updateProfile(targetId, { role });
}

export async function setStaffActive(targetId: string, active: boolean): Promise<void> {
  const actor = await requirePermission("staff.manage");
  if (targetId === actor.id) throw new Error("You cannot deactivate yourself.");
  await updateProfile(targetId, { is_active: active });
}

async function updateProfile(targetId: string, values: { role?: AppRole; is_active?: boolean }) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").update(values).eq("id", targetId).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("User not found.");
}
