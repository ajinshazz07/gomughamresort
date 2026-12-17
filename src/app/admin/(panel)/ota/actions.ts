"use server";

import { refresh } from "next/cache";
import { toActionError } from "@/shared/lib/action-error";
import type { ActionResult } from "@/features/auth/schemas/auth";
import { createConnection, createMapping, deleteMapping, retryItem, setConnectionStatus, syncNow } from "@/features/ota/services/staff-ota.service";

async function run(work: () => Promise<string>): Promise<ActionResult> {
  let message: string;
  try {
    message = await work();
  } catch (e) {
    return toActionError(e);
  }
  refresh();
  return { ok: true, message };
}

export async function createConnectionAction(input: { name: string; provider: string; propertyId: string; secretName: string }): Promise<ActionResult> {
  return run(() => createConnection(input));
}

export async function setConnectionStatusAction(id: string, status: string): Promise<ActionResult> {
  return run(() => setConnectionStatus(id, status));
}

export async function createMappingAction(input: { connectionId: string; ratePlanId: string; externalRoomId: string; externalRateId: string }): Promise<ActionResult> {
  return run(() => createMapping(input));
}

export async function deleteMappingAction(id: string): Promise<ActionResult> {
  return run(() => deleteMapping(id));
}

export async function syncNowAction(connectionId: string): Promise<ActionResult> {
  return run(() => syncNow(connectionId));
}

export async function retryAction(kind: string, id: string): Promise<ActionResult> {
  return run(() => retryItem(kind, id));
}
