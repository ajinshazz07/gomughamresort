"use server";

import { updateTag } from "next/cache";
import { toActionError } from "@/shared/lib/action-error";
import type { ActionResult } from "@/features/auth/schemas/auth";
import type { MediaOption } from "@/features/cms/components/admin/media-picker";
import { deleteMedia, replaceMedia, updateAltText, uploadMedia } from "@/features/cms/services/media.service";
import { IMAGE_SLOTS, slotSetting } from "@/features/website/lib/site-images";

function dimension(form: FormData, key: string): number | null {
  const n = Number(form.get(key));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

export async function uploadMediaAction(form: FormData): Promise<ActionResult> {
  try {
    await uploadMedia({
      file: form.get("file") as File,
      altText: String(form.get("altText") ?? ""),
      width: dimension(form, "width"),
      height: dimension(form, "height"),
    });
    updateTag("cms");
    return { ok: true, message: "Uploaded." };
  } catch (e) {
    return toActionError(e);
  }
}

/** Upload from the image picker: the new image comes back so the picker can choose it at once. */
export async function uploadAndChooseMediaAction(form: FormData): Promise<{ ok: true; item: MediaOption } | { ok: false; error: string }> {
  try {
    const item = await uploadMedia({
      file: form.get("file") as File,
      altText: String(form.get("altText") ?? ""),
      width: dimension(form, "width"),
      height: dimension(form, "height"),
    });
    updateTag("cms");
    return { ok: true, item };
  } catch (e) {
    return toActionError(e);
  }
}

export async function replaceMediaAction(id: string, form: FormData): Promise<ActionResult> {
  try {
    await replaceMedia(id, form.get("file") as File, { width: dimension(form, "width"), height: dimension(form, "height") });
    updateTag("cms");
    return { ok: true, message: "Replaced." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function updateAltTextAction(id: string, altText: string): Promise<ActionResult> {
  try {
    await updateAltText(id, altText);
    updateTag("cms");
    return { ok: true, message: "Saved." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function deleteMediaAction(id: string): Promise<ActionResult> {
  try {
    const result = await deleteMedia(id);
    if (!result.ok) {
      const names = result.usedBy.map((u) => {
        if (u.kind === "setting") {
          const slot = IMAGE_SLOTS.find((s) => slotSetting(s.key) === u.label);
          return slot ? `Site images, “${slot.label}”` : `the setting “${u.label}”`;
        }
        return `${u.kind === "facility" ? "the facility" : "the page"} “${u.label}”`;
      });
      return { ok: false, error: `This photo is still in use on ${[...new Set(names)].join("; ")}. Choose a different photo there (or “Use the original photo” on Site images), then delete it.` };
    }
    updateTag("cms");
    return { ok: true };
  } catch (e) {
    return toActionError(e);
  }
}
