import type { OtaReservationEvent } from "./reservation-schema";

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

export type OtaPushResult = { ok: true; summary: string } | { ok: false; retryable: boolean; summary: string };

export interface ChannelManagerAdapter {
  provider: string;
  /** Reads the property ID so the connection (and its secret) can be found; no side effects. */
  propertyIdFrom(rawBody: string): string | null;
  webhookSignatureOk(rawBody: string, headers: Headers, secret: string): boolean;
  /** Provider payload → internal events. Non-reservation events (pings) → []. Throws OtaPayloadError. */
  parseEvents(rawBody: string): OtaReservationEvent[];
  push(payload: OtaSyncPayload, conn: { propertyExternalId: string; secret: string }): Promise<OtaPushResult>;
}
