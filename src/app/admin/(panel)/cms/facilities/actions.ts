"use server";

import { updateTag } from "next/cache";
import { toActionError } from "@/shared/lib/action-error";
import type { FacilityInput } from "@/features/cms/lib/facility-icons";
import type { ActionResult } from "@/features/auth/schemas/auth";
import {
  createFacility,
  deleteFacility,
  moveFacility,
  setFacilityPublished,
  updateFacility,
} from "@/features/cms/services/facilities.service";

async function run(fn: () => Promise<unknown>, message?: string): Promise<ActionResult> {
  try {
    await fn();
    updateTag("cms");
    return { ok: true, message };
  } catch (e) {
    return toActionError(e);
  }
}

export async function createFacilityAction(values: FacilityInput) {
  return run(() => createFacility(values), "Facility added. Publish it to show it on the site.");
}
export async function updateFacilityAction(id: string, values: FacilityInput) {
  return run(() => updateFacility(id, values), "Saved.");
}
export async function deleteFacilityAction(id: string) {
  return run(() => deleteFacility(id));
}
export async function moveFacilityAction(id: string, direction: "up" | "down") {
  return run(() => moveFacility(id, direction));
}
export async function setFacilityPublishedAction(id: string, published: boolean) {
  return run(() => setFacilityPublished(id, published));
}
