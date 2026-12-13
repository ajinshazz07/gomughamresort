import { readFileSync } from "node:fs";
import { serviceClient } from "./supabase-admin";

/** Stores a fixture image in the media bucket with a media_library row (service role). */
export async function createTestMedia(altText: string, fixture = "tests/e2e/fixtures/sample.jpg") {
  const db = serviceClient();
  const path = `e2e/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const bytes = readFileSync(fixture);
  const { error: uploadError } = await db.storage.from("media").upload(path, bytes, { contentType: "image/jpeg" });
  if (uploadError) throw uploadError;
  const { data, error } = await db
    .from("media_library")
    .insert({ storage_path: path, file_name: "sample.jpg", mime_type: "image/jpeg", size_bytes: bytes.length, width: 320, height: 240, alt_text: altText })
    .select("id, storage_path")
    .single();
  if (error || !data) throw error ?? new Error("media insert failed");
  return data;
}

export function publicMediaUrl(storagePath: string) {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/media/${storagePath}`;
}

export async function getMediaRow(id: string) {
  const { data } = await serviceClient().from("media_library").select("*").eq("id", id).maybeSingle();
  return data;
}
