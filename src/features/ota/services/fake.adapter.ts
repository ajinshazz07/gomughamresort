import { createHash } from "node:crypto";
import { hmacHex, safeEqualHex } from "@/features/payments/services/signatures";
import type { ChannelManagerAdapter, OtaInvalidEvent, OtaPushResult, OtaSyncPayload } from "./ota-adapter.interface";
import { OtaPayloadError } from "./ota-errors";
import { otaReservationEventSchema, type OtaReservationEvent } from "../schemas/reservation-schema";

function readJson(rawBody: string): unknown {
  try {
    return JSON.parse(rawBody);
  } catch {
    return undefined;
  }
}

/**
 * A channel manager for local development and tests. Body: `{ propertyId, events: OtaReservationEvent[] }`,
 * header `x-ota-signature` = hex HMAC-SHA256 of the raw body. Refused in production by `adapterFor`.
 */
export class FakeAdapter implements ChannelManagerAdapter {
  readonly provider = "fake";

  propertyIdFrom(rawBody: string): string | null {
    const body = readJson(rawBody);
    if (typeof body !== "object" || body === null) return null;
    const id = (body as { propertyId?: unknown }).propertyId;
    return typeof id === "string" && id.length > 0 && id.length <= 100 ? id : null;
  }

  webhookSignatureOk(rawBody: string, headers: Headers, secret: string): boolean {
    const given = headers.get("x-ota-signature");
    if (!given) return false;
    return safeEqualHex(hmacHex(secret, rawBody), given);
  }

  parseEvents(rawBody: string): (OtaReservationEvent | OtaInvalidEvent)[] {
    const body = readJson(rawBody);
    if (typeof body !== "object" || body === null || !Array.isArray((body as { events?: unknown }).events)) {
      throw new OtaPayloadError("The body is not a channel manager message.");
    }
    return (body as { events: unknown[] }).events.map((raw, index) => {
      const parsed = otaReservationEventSchema.safeParse(raw);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const given = typeof raw === "object" && raw !== null ? (raw as { externalEventId?: unknown }).externalEventId : undefined;
        const externalEventId =
          typeof given === "string" && given.length > 0 && given.length <= 200
            ? given
            : `invalid-${createHash("sha256").update(JSON.stringify(raw) ?? String(index)).digest("hex").slice(0, 32)}`;
        return { invalid: true as const, externalEventId, reason: `Event is not valid: ${issue?.path.join(".") || "event"}.`, raw };
      }
      return parsed.data;
    });
  }

  async push(payload: OtaSyncPayload): Promise<OtaPushResult> {
    if (payload.mappings.some((mapping) => mapping.externalRoomId.startsWith("fail-"))) {
      return { ok: false, retryable: true, summary: "fake: channel manager unavailable" };
    }
    if (payload.mappings.some((mapping) => mapping.externalRoomId.startsWith("reject-"))) {
      return { ok: false, retryable: false, summary: "fake: rejected" };
    }
    return { ok: true, summary: `fake: ${payload.days.length} days` };
  }
}
