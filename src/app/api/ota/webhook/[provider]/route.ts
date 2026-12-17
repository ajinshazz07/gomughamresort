import { NO_STORE } from "@/features/bookings/services/booking-api";
import { handleOtaWebhook } from "@/features/ota/services/webhook-processor.service";

/**
 * POST /api/ota/webhook/<provider> — channel manager messages. No session and no per-user rate limit: the
 * provider's signature over the raw body is the only credential, so the body is read as text first.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/ota/webhook/[provider]">) {
  const rawBody = await request.text();
  const { provider } = await ctx.params;
  try {
    const { status, body } = await handleOtaWebhook(provider, rawBody, request.headers);
    return Response.json(body, { status, headers: NO_STORE });
  } catch (e) {
    console.error("ota webhook failed", e instanceof Error ? e.message : "unknown error");
    return Response.json({ error: "error" }, { status: 500, headers: NO_STORE });
  }
}
