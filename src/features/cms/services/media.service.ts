import "server-only";
import { createClient } from "@/server/supabase/server";
import { IMAGE_EXTENSIONS, sniffImageType, type ImageMimeType } from "@/features/cms/lib/image-type";
import { mediaPublicUrl, type MediaItem } from "@/shared/lib/media-url";
import { UserFacingError } from "@/shared/lib/action-error";
import { requirePermission } from "@/features/auth/services/session";
import { logAdminAction } from "@/server/audit/audit.service";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type MediaListItem = MediaItem & { fileName: string; sizeBytes: number; createdAt: string };
export type MediaUsage = { kind: string; label: string };
type Dimensions = { width: number | null; height: number | null };

function cleanDimension(n: number | null): number | null {
  return n !== null && Number.isInteger(n) && n >= 1 && n <= 20000 ? n : null;
}

/** Checks size and real file type (from the first bytes, never the name). */
async function readImage(file: File): Promise<{ bytes: Uint8Array; mime: ImageMimeType }> {
  if (!(file instanceof File) || file.size === 0) throw new UserFacingError("Choose an image to upload.");
  if (file.size > MAX_IMAGE_BYTES) throw new UserFacingError("Images must be 5 MB or smaller.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffImageType(bytes.subarray(0, 16));
  if (!mime) throw new UserFacingError("Upload a JPEG, PNG, WebP or AVIF image.");
  return { bytes, mime };
}

function newStoragePath(mime: ImageMimeType): string {
  const now = new Date();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${now.getUTCFullYear()}/${month}/${crypto.randomUUID()}.${IMAGE_EXTENSIONS[mime]}`;
}

function cleanFileName(name: string): string {
  return (name.replace(/[^\w.\- ]+/g, "").trim() || "image").slice(0, 255);
}

function cleanAlt(alt: string): string {
  const value = alt.trim();
  if (value.length > 250) throw new UserFacingError("Alt text must be 250 characters or fewer.");
  return value;
}

export async function listMedia(): Promise<MediaListItem[]> {
  await requirePermission("cms.view");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("media_library")
    .select("id, storage_path, file_name, alt_text, width, height, size_bytes, created_at")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map((m) => ({
    id: m.id,
    url: mediaPublicUrl(m.storage_path),
    alt: m.alt_text,
    width: m.width,
    height: m.height,
    fileName: m.file_name,
    sizeBytes: m.size_bytes,
    createdAt: m.created_at,
  }));
}

/** Uploads an image to the library and returns it ready to show (the picker chooses it at once). */
export async function uploadMedia(input: { file: File; altText: string } & Dimensions): Promise<MediaItem & { fileName: string }> {
  const user = await requirePermission("media.manage");
  const altText = cleanAlt(input.altText);
  const { bytes, mime } = await readImage(input.file);
  const supabase = await createClient();
  const path = newStoragePath(mime);

  const { error: uploadError } = await supabase.storage.from("media").upload(path, bytes, { contentType: mime, upsert: false });
  if (uploadError) throw new Error(`upload failed: ${uploadError.message}`);

  const fileName = cleanFileName(input.file.name);
  const width = cleanDimension(input.width);
  const height = cleanDimension(input.height);
  const { data, error } = await supabase
    .from("media_library")
    .insert({
      storage_path: path,
      file_name: fileName,
      mime_type: mime,
      size_bytes: bytes.length,
      width,
      height,
      alt_text: altText,
      uploaded_by: user.id,
    })
    .select("id")
    .single();
  if (error || !data) {
    await supabase.storage.from("media").remove([path]);
    throw new Error(`media row failed: ${error?.message}`);
  }
  return { id: data.id, url: mediaPublicUrl(path), alt: altText, width, height, fileName };
}

export async function updateAltText(id: string, altText: string): Promise<void> {
  await requirePermission("media.manage");
  const supabase = await createClient();
  const { data, error } = await supabase.from("media_library").update({ alt_text: cleanAlt(altText) }).eq("id", id).select("id");
  if (error) throw error;
  if (!data.length) throw new UserFacingError("That image no longer exists.");
}

/** Swaps the file behind a media item. Pages refer to the id, so they keep working. */
export async function replaceMedia(id: string, file: File, dims: Dimensions): Promise<void> {
  await requirePermission("media.manage");
  const { bytes, mime } = await readImage(file);
  const supabase = await createClient();
  const { data: current } = await supabase.from("media_library").select("storage_path").eq("id", id).maybeSingle();
  if (!current) throw new UserFacingError("That image no longer exists.");

  const path = newStoragePath(mime);
  const { error: uploadError } = await supabase.storage.from("media").upload(path, bytes, { contentType: mime, upsert: false });
  if (uploadError) throw new Error(`upload failed: ${uploadError.message}`);

  const { error } = await supabase
    .from("media_library")
    .update({
      storage_path: path,
      file_name: cleanFileName(file.name),
      mime_type: mime,
      size_bytes: bytes.length,
      width: cleanDimension(dims.width),
      height: cleanDimension(dims.height),
    })
    .eq("id", id);
  if (error) {
    await supabase.storage.from("media").remove([path]);
    throw new Error(`media update failed: ${error.message}`);
  }
  await supabase.storage.from("media").remove([current.storage_path]);
}

export async function deleteMedia(id: string): Promise<{ ok: true } | { ok: false; usedBy: MediaUsage[] }> {
  const user = await requirePermission("media.manage");
  const supabase = await createClient();
  const { data: usage, error: usageError } = await supabase.rpc("media_usage", { p_media_id: id });
  if (usageError) throw usageError;
  if (usage.length) return { ok: false, usedBy: usage };

  const { data: deleted, error } = await supabase.from("media_library").delete().eq("id", id).select("storage_path, file_name");
  if (error) throw error;
  if (!deleted.length) throw new UserFacingError("That image no longer exists.");
  await supabase.storage.from("media").remove([deleted[0].storage_path]);
  await logAdminAction({
    actorId: user.id,
    action: "media.deleted",
    entityType: "media",
    entityId: id,
    metadata: { fileName: deleted[0].file_name, storagePath: deleted[0].storage_path },
  });
  return { ok: true };
}
