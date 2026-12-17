import "server-only";
import { createAdminClient } from "@/server/supabase/admin";
import type { Json } from "@/types/database";
import { adapterFor, connectionSecret } from "./adapters";
import type { OtaSyncPayload } from "./ota-adapter.interface";
import { OtaConfigError } from "./ota-errors";

export type SyncRow = { id: string; connection_id: string; retry_count: number };

export type SyncDeps = {
  claim(limit: number): Promise<SyncRow[]>;
  connection(id: string): Promise<{ provider: string; propertyExternalId: string; secretReference: string } | null>;
  payload(id: string): Promise<OtaSyncPayload>;
  saveRequest(id: string, payload: OtaSyncPayload): Promise<void>;
  finish(id: string, ok: boolean, retryable: boolean, response: string): Promise<void>;
  adapterFor: typeof adapterFor;
  secret: typeof connectionSecret;
};

export type SyncBatchSummary = { claimed: number; sent: number; retrying: number; failed: number };

/** Mirrors `ota_finish_sync`: a retryable failure is tried again until the row has been retried this many times. */
const MAX_RETRIES = 8;

function defaultDeps(): SyncDeps {
  const db = createAdminClient();
  return {
    async claim(limit) {
      const { data, error } = await db.rpc("ota_claim_sync_batch", { p_limit: limit });
      if (error) throw new Error(`ota_claim_sync_batch failed (${error.code})`);
      return data ?? [];
    },
    async connection(id) {
      const { data, error } = await db.from("ota_connections").select("provider, property_external_id, secret_reference").eq("id", id).maybeSingle();
      if (error) throw new Error(`ota connection lookup failed (${error.code})`);
      return data ? { provider: data.provider, propertyExternalId: data.property_external_id, secretReference: data.secret_reference } : null;
    },
    async payload(id) {
      const { data, error } = await db.rpc("ota_sync_payload", { p_id: id });
      if (error) throw new Error(`ota_sync_payload failed (${error.code})`);
      return data as unknown as OtaSyncPayload;
    },
    async saveRequest(id, payload) {
      const { error } = await db.from("ota_sync_logs").update({ request_summary: payload as unknown as NonNullable<Json> }).eq("id", id);
      if (error) throw new Error(`ota sync request save failed (${error.code})`);
    },
    async finish(id, ok, retryable, response) {
      const { error } = await db.rpc("ota_finish_sync", { p_id: id, p_ok: ok, p_retryable: retryable, p_response: response });
      if (error) throw new Error(`ota_finish_sync failed (${error.code})`);
    },
    adapterFor,
    secret: connectionSecret,
  };
}

type Outcome = { ok: boolean; retryable: boolean; summary: string };

async function pushRow(row: SyncRow, deps: SyncDeps): Promise<Outcome> {
  try {
    const conn = await deps.connection(row.connection_id);
    if (!conn) return { ok: false, retryable: false, summary: "Connection not found." };
    const adapter = deps.adapterFor(conn.provider);
    const secret = deps.secret(conn.secretReference);
    const payload = await deps.payload(row.id);
    await deps.saveRequest(row.id, payload);
    const result = await adapter.push(payload, { propertyExternalId: conn.propertyExternalId, secret });
    return result.ok ? { ok: true, retryable: false, summary: result.summary } : result;
  } catch (e) {
    // Our own configuration messages name only an environment variable. Any other error is kept to its name:
    // a provider's error text can carry request details.
    if (e instanceof OtaConfigError) return { ok: false, retryable: false, summary: e.message };
    return { ok: false, retryable: true, summary: e instanceof Error ? e.name : "unknown error" };
  }
}

/** Claims due rows, pushes each through its channel manager, and records the result with the retry rules. */
export async function runSyncBatch(limit = 20, deps: SyncDeps = defaultDeps()): Promise<SyncBatchSummary> {
  const rows = await deps.claim(limit);
  const summary: SyncBatchSummary = { claimed: rows.length, sent: 0, retrying: 0, failed: 0 };
  for (const row of rows) {
    const outcome = await pushRow(row, deps);
    try {
      await deps.finish(row.id, outcome.ok, outcome.ok ? false : outcome.retryable, outcome.summary);
    } catch {
      // One row's bookkeeping failing must not abandon the rest of the batch; the row is retaken when it is stale.
      console.error("ota sync finish failed");
      summary.failed += 1;
      continue;
    }
    if (outcome.ok) summary.sent += 1;
    else if (outcome.retryable && row.retry_count < MAX_RETRIES) summary.retrying += 1;
    else summary.failed += 1;
  }
  return summary;
}
