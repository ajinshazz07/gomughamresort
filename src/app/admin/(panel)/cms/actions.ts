"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { toActionError } from "@/shared/lib/action-error";
import type { NewPageInput, PageMetaInput } from "@/features/cms/lib/page-meta";
import type { SectionType } from "@/features/cms/schemas/sections";
import type { ActionResult } from "@/features/auth/schemas/auth";
import {
  addSection,
  createPage,
  deletePage,
  deleteSection,
  moveSection,
  publishPage,
  unpublishPage,
  updatePageMeta,
  updateSection,
} from "@/features/cms/services/pages.service";

// Draft edits never change the public site, so they refresh the admin view only
// (publish/unpublish call updateTag('cms') instead).

export async function createPageAction(values: NewPageInput): Promise<ActionResult> {
  let id: string;
  try {
    ({ id } = await createPage(values));
  } catch (e) {
    const result = toActionError(e);
    if (result.error === "Another page already uses that address.") return { ...result, fieldErrors: { slug: [result.error] } };
    return result;
  }
  redirect(`/admin/cms/pages/${id}`);
}

export async function updatePageMetaAction(id: string, values: PageMetaInput): Promise<ActionResult> {
  try {
    await updatePageMeta(id, values);
    refresh();
    return { ok: true, message: "Page settings saved." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function addSectionAction(pageId: string, type: SectionType): Promise<ActionResult> {
  try {
    await addSection(pageId, type);
    refresh();
    return { ok: true };
  } catch (e) {
    return toActionError(e);
  }
}

export async function updateSectionAction(sectionId: string, content: unknown): Promise<ActionResult> {
  try {
    const result = await updateSection(sectionId, content);
    if (!result.ok) return { ok: false, error: result.errors.join(" ") };
    refresh();
    return { ok: true, message: "Saved." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function moveSectionAction(sectionId: string, direction: "up" | "down"): Promise<ActionResult> {
  try {
    await moveSection(sectionId, direction);
    refresh();
    return { ok: true };
  } catch (e) {
    return toActionError(e);
  }
}

export async function deleteSectionAction(sectionId: string): Promise<ActionResult> {
  try {
    await deleteSection(sectionId);
    refresh();
    return { ok: true };
  } catch (e) {
    return toActionError(e);
  }
}

export async function deletePageAction(id: string): Promise<ActionResult> {
  try {
    await deletePage(id);
  } catch (e) {
    return toActionError(e);
  }
  redirect("/admin/cms");
}

export type PublishResult = ActionResult | { ok: false; error: string; sectionErrors: { position: number; messages: string[] }[] };

export async function publishPageAction(id: string): Promise<PublishResult> {
  try {
    const result = await publishPage(id);
    if (!result.ok) {
      return { ok: false, error: "Fix these sections before publishing:", sectionErrors: result.errors };
    }
    updateTag("cms");
    return { ok: true, message: "Published." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function unpublishPageAction(id: string): Promise<ActionResult> {
  try {
    await unpublishPage(id);
    updateTag("cms");
    return { ok: true, message: "Unpublished." };
  } catch (e) {
    return toActionError(e);
  }
}
