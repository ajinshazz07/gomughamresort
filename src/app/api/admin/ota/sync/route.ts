import { z } from "zod";
import { getRequestSupabase } from "@/server/supabase/request";
import { NO_STORE, jsonError } from "@/features/bookings/services/booking-api";
import { logAdminAction } from "@/server/audit/audit.service";
import { runSyncBatch } from "@/features/ota/services/sync-worker.service";

const bodySchema = z.object({ connectionId: z.guid() });

/**
 * POST /api/admin/ota/sync { connectionId } — queues availability and rates for every mapping of the connection
 * (needs `ota.sync`, checked by the database function), audits it, then sends one batch right away.
 */
export async function POST(request: Request) {
  try {
    const { db, userId } = await getRequestSupabase(request);
    if (!userId) return jsonError(401, "Sign in first.");
    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return jsonError(400, "Send a connection id.");

    const { data: queued, error } = await db.rpc("ota_request_full_sync", { p_connection_id: body.data.connectionId });
    if (error) {
      if (error.code === "42501") return jsonError(403, "You don't have permission to do that.");
      if (error.code === "22023") return jsonError(404, "Connection not found.");
      throw new Error(`ota_request_full_sync failed (${error.code})`);
    }
    await logAdminAction({
      actorId: userId, action: "ota.sync_requested", entityType: "ota_connection", entityId: body.data.connectionId, metadata: { queued },
    });
    return Response.json({ queued, ...(await runSyncBatch()) }, { headers: NO_STORE });
  } catch (e) {
    console.error("ota manual sync failed", e instanceof Error ? e.message : "unknown error");
    return jsonError(500, "Something went wrong. Please try again.");
  }
}
