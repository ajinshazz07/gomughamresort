import "server-only";
import { createClient } from "@/server/supabase/server";
import { requirePermission } from "@/features/auth/services/session";
import { logAdminAction } from "@/server/audit/audit.service";
import { UserFacingError } from "@/shared/lib/action-error";
import { IMAGE_SLOT_KEYS, slotSetting } from "@/features/website/lib/site-images";

/** Slot key -> the media id chosen for it (slots on the built-in photo are left out). */
export async function getChosenSiteImages(): Promise<Record<string, string>> {
  await requirePermission("media.manage");
  const supabase = await createClient();
  const { data, error } = await supabase.from("site_settings").select("setting_key, setting_value").like("setting_key", "image.%");
  if (error) throw error;
  const chosen: Record<string, string> = {};
  for (const row of data) {
    const key = row.setting_key.slice("image.".length);
    if (row.setting_value && IMAGE_SLOT_KEYS.includes(key)) chosen[key] = row.setting_value;
  }
  return chosen;
}

/** Puts a library photo in a slot, or (mediaId null) puts the built-in photo back. */
export async function setSiteImage(slot: string, mediaId: string | null): Promise<void> {
  const user = await requirePermission("media.manage");
  if (!IMAGE_SLOT_KEYS.includes(slot)) throw new UserFacingError("That photo slot does not exist.");
  const supabase = await createClient();
  if (mediaId) {
    const { data } = await supabase.from("media_library").select("id").eq("id", mediaId).maybeSingle();
    if (!data) throw new UserFacingError("That photo is no longer in the library. Choose another.");
  }
  const { data, error } = await supabase
    .from("site_settings")
    .update({ setting_value: mediaId ?? "", updated_by: user.id })
    .eq("setting_key", slotSetting(slot))
    .select("setting_key");
  if (error) throw error;
  if (!data.length) throw new UserFacingError("Could not save. Please try again.");
  await logAdminAction({ actorId: user.id, action: "site_image.updated", entityType: "site_settings", entityId: slotSetting(slot), metadata: { slot, reset: mediaId === null } });
}
