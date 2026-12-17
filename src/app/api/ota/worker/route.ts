import { otaWorkerSecret } from "@/shared/lib/env.server";
import { NO_STORE } from "@/features/bookings/services/booking-api";
import { safeEqualHex } from "@/features/payments/services/signatures";
import { runSyncBatch } from "@/features/ota/services/sync-worker.service";

/**
 * POST /api/ota/worker — called every minute by the database cron (pg_cron through pg_net). No session: the shared
 * secret in `x-ota-worker-secret` is the only credential. Sends the due availability and rate updates.
 */
export async function POST(request: Request) {
  try {
    const given = request.headers.get("x-ota-worker-secret") ?? "";
    if (!safeEqualHex(otaWorkerSecret(), given)) {
      return Response.json({ error: "Not allowed." }, { status: 401, headers: NO_STORE });
    }
    return Response.json(await runSyncBatch(), { headers: NO_STORE });
  } catch (e) {
    console.error("ota worker failed", e instanceof Error ? e.message : "unknown error");
    return Response.json({ error: "error" }, { status: 500, headers: NO_STORE });
  }
}
