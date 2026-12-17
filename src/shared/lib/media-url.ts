import { publicEnv } from "@/shared/lib/env";

export type MediaItem = { id: string; url: string; alt: string; width: number | null; height: number | null };

export function mediaPublicUrl(storagePath: string): string {
  const path = storagePath.split("/").map(encodeURIComponent).join("/");
  return `${publicEnv().NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/media/${path}`;
}
