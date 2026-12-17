import "server-only";
import { createAdminClient } from "@/server/supabase/admin";
import type { Json } from "@/types/database";

export type AdminAction = {
  actorId: string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, Json>;
};

/** Writes one admin_audit_logs row (service role: users have no insert permission). */
export async function logAdminAction(input: AdminAction): Promise<void> {
  const { error } = await createAdminClient().from("admin_audit_logs").insert({
    actor_id: input.actorId,
    action: input.action,
    entity_type: input.entityType,
    entity_id: input.entityId ?? null,
    metadata: input.metadata ?? {},
  });
  if (error) throw new Error(`Audit log failed: ${error.message}`);
}
