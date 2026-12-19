import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/server/supabase/public";
import { slotSetting, IMAGE_SLOTS, type SiteImages } from "@/features/website/lib/site-images";
import { getMediaByIds } from "./public-cms.service";

/**
 * The photos an editor has chosen for the home page slots. A slot that is empty, or whose photo was deleted,
 * is left out, so the site falls back to the built-in photo and never shows a broken image.
 */
export async function getSiteImages(): Promise<SiteImages> {
  "use cache";
  cacheTag("cms");
  cacheLife("days");
  const { data } = await createPublicClient().from("site_settings").select("setting_key, setting_value").like("setting_key", "image.%");
  const chosen = new Map((data ?? []).filter((r) => r.setting_value).map((r) => [r.setting_key, r.setting_value]));
  const media = await getMediaByIds([...chosen.values()]);
  const images: SiteImages = {};
  for (const slot of IMAGE_SLOTS) {
    const id = chosen.get(slotSetting(slot.key));
    const item = id ? media[id] : undefined;
    if (item) images[slot.key] = { src: item.url, alt: item.alt.trim() || slot.fallback.alt };
  }
  return images;
}
