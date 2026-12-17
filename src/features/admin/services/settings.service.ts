import "server-only";
import { createClient } from "@/server/supabase/server";
import { SETTING_KEYS, settingsSchema, type SettingKey, type SettingsInput } from "@/features/admin/schemas/settings";
import { requirePermission } from "@/features/auth/services/session";
import { logAdminAction } from "@/server/audit/audit.service";

export async function getSettings(): Promise<Record<SettingKey, string>> {
  await requirePermission("settings.view");
  const supabase = await createClient();
  const { data, error } = await supabase.from("site_settings").select("setting_key, setting_value");
  if (error) throw error;
  const values = Object.fromEntries(SETTING_KEYS.map((k) => [k, ""])) as Record<SettingKey, string>;
  for (const row of data) {
    if ((SETTING_KEYS as readonly string[]).includes(row.setting_key)) values[row.setting_key as SettingKey] = row.setting_value;
  }
  return values;
}

/** Saves the changed keys only, and audits which keys changed (not their values). */
export async function updateSettings(input: SettingsInput): Promise<{ changed: SettingKey[] }> {
  const user = await requirePermission("settings.manage");
  const values = settingsSchema.parse(input);
  const current = await getSettings();
  const changed = SETTING_KEYS.filter((k) => values[k] !== undefined && values[k] !== current[k]);
  if (!changed.length) return { changed };

  const supabase = await createClient();
  for (const key of changed) {
    const { error } = await supabase
      .from("site_settings")
      .update({ setting_value: values[key] ?? "", updated_by: user.id })
      .eq("setting_key", key);
    if (error) throw error;
  }
  await logAdminAction({ actorId: user.id, action: "settings.updated", entityType: "site_settings", metadata: { keys: changed } });
  return { changed };
}
