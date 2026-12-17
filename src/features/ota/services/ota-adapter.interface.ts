import type { OtaReservationEvent } from "../schemas/reservation-schema";

export type OtaSyncDay = {
  date: string;
  available?: number;
  priceMinor?: number;
  minStay?: number;
  closedToArrival?: boolean;
  stopSell?: boolean;
};

/** The jsonb built by `public.ota_sync_payload` when a sync row is sent. */
export type OtaSyncPayload = {
  action: "availability" | "rates";
  connectionId: string;
  propertyExternalId: string;
  mappings: { externalRoomId: string; externalRateId: string }[];
  days: OtaSyncDay[];
};

/** One event of a message that cannot be used. It is stored `failed` with the reason, so the message still gets a 200. */
export type OtaInvalidEvent = { invalid: true; externalEventId: string; reason: string; raw: unknown };

export type OtaPushResult = { ok: true; summary: string } | { ok: false; retryable: boolean; summary: string };

export interface ChannelManagerAdapter {
  provider: string;
  /** Reads the property ID so the connection (and its secret) can be found; no side effects. */
  propertyIdFrom(rawBody: string): string | null;
  webhookSignatureOk(rawBody: string, headers: Headers, secret: string): boolean;
  /**
   * Provider payload → internal events. Non-reservation events (pings) → []. Throws OtaPayloadError only when the
   * whole message is unreadable; a single bad event comes back as an `OtaInvalidEvent`, so the others are kept.
   */
  parseEvents(rawBody: string): (OtaReservationEvent | OtaInvalidEvent)[];
  push(payload: OtaSyncPayload, conn: { propertyExternalId: string; secret: string }): Promise<OtaPushResult>;
}
