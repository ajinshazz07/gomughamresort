import { describe, expect, it, vi } from "vitest";
import { OtaConfigError } from "@/features/ota/services/ota-errors";
import type { ChannelManagerAdapter, OtaPushResult, OtaSyncPayload } from "@/features/ota/services/ota-adapter.interface";
import { runSyncBatch, type SyncDeps } from "@/features/ota/services/sync-worker.service";
import { parseOtaWorkerSecret } from "@/shared/lib/env.server";

const payload: OtaSyncPayload = {
  action: "availability",
  connectionId: "c1",
  propertyExternalId: "PROP-1",
  mappings: [{ externalRoomId: "R1", externalRateId: "P1" }],
  days: [{ date: "2026-12-20", available: 2 }],
};

function harness(opts: { rows?: { id: string; retry_count: number }[]; push?: () => Promise<OtaPushResult>; secret?: () => string } = {}) {
  const finish = vi.fn(async () => {});
  const saveRequest = vi.fn(async () => {});
  const push = vi.fn(opts.push ?? (async () => ({ ok: true, summary: "fake: 1 days" }) as OtaPushResult));
  const adapter: ChannelManagerAdapter = {
    provider: "fake", propertyIdFrom: () => null, webhookSignatureOk: () => false, parseEvents: () => [], push,
  };
  const deps: SyncDeps = {
    claim: async () => (opts.rows ?? [{ id: "s1", retry_count: 0 }]).map((r) => ({ ...r, connection_id: "c1" })),
    connection: async () => ({ provider: "fake", propertyExternalId: "PROP-1", secretReference: "OTA_FAKE_SECRET" }),
    payload: async () => payload,
    saveRequest,
    finish,
    adapterFor: () => adapter,
    secret: opts.secret ?? (() => "s3cret"),
  };
  return { deps, finish, saveRequest, push };
}

describe("runSyncBatch", () => {
  it("one row's bookkeeping failing does not abandon the rest of the batch", async () => {
    const { deps, finish } = harness({ rows: [{ id: "s1", retry_count: 0 }, { id: "s2", retry_count: 0 }] });
    finish.mockRejectedValueOnce(new Error("db down"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await runSyncBatch(20, deps)).toEqual({ claimed: 2, sent: 1, retrying: 0, failed: 1 });
    expect(finish).toHaveBeenCalledTimes(2);
    spy.mockRestore();
  });

  it("does nothing when nothing is due", async () => {
    const { deps, finish } = harness({ rows: [] });
    expect(await runSyncBatch(20, deps)).toEqual({ claimed: 0, sent: 0, retrying: 0, failed: 0 });
    expect(finish).not.toHaveBeenCalled();
  });

  it("an ok push finishes the row as sent, after saving what was sent", async () => {
    const { deps, finish, saveRequest } = harness();
    expect(await runSyncBatch(20, deps)).toEqual({ claimed: 1, sent: 1, retrying: 0, failed: 0 });
    expect(saveRequest).toHaveBeenCalledWith("s1", payload);
    expect(finish).toHaveBeenCalledWith("s1", true, false, "fake: 1 days");
  });

  it("a retryable failure goes back for another try", async () => {
    const { deps, finish } = harness({ push: async () => ({ ok: false, retryable: true, summary: "fake: channel manager unavailable" }) });
    expect(await runSyncBatch(20, deps)).toEqual({ claimed: 1, sent: 0, retrying: 1, failed: 0 });
    expect(finish).toHaveBeenCalledWith("s1", false, true, "fake: channel manager unavailable");
  });

  it("a retryable failure on the last allowed retry counts as failed, like the database", async () => {
    const { deps, finish } = harness({ rows: [{ id: "s1", retry_count: 8 }], push: async () => ({ ok: false, retryable: true, summary: "down" }) });
    expect(await runSyncBatch(20, deps)).toEqual({ claimed: 1, sent: 0, retrying: 0, failed: 1 });
    expect(finish).toHaveBeenCalledWith("s1", false, true, "down");
  });

  it("a rejection is not retried", async () => {
    const { deps, finish } = harness({ push: async () => ({ ok: false, retryable: false, summary: "fake: rejected" }) });
    expect(await runSyncBatch(20, deps)).toEqual({ claimed: 1, sent: 0, retrying: 0, failed: 1 });
    expect(finish).toHaveBeenCalledWith("s1", false, false, "fake: rejected");
  });

  it("an exception from push is retryable and records only the error name, never its message", async () => {
    const { deps, finish } = harness({
      push: async () => {
        throw new TypeError("fetch failed for key s3cret-token-abc");
      },
    });
    expect(await runSyncBatch(20, deps)).toEqual({ claimed: 1, sent: 0, retrying: 1, failed: 0 });
    expect(finish).toHaveBeenCalledWith("s1", false, true, "TypeError");
    expect(JSON.stringify(finish.mock.calls)).not.toContain("s3cret-token-abc");
  });

  it("a missing secret fails the row without retrying, naming the variable", async () => {
    const { deps, finish, push } = harness({
      secret: () => {
        throw new OtaConfigError("Secret OTA_FAKE_SECRET is not set.");
      },
    });
    expect(await runSyncBatch(20, deps)).toEqual({ claimed: 1, sent: 0, retrying: 0, failed: 1 });
    expect(push).not.toHaveBeenCalled();
    expect(finish).toHaveBeenCalledWith("s1", false, false, "Secret OTA_FAKE_SECRET is not set.");
  });

  it("one bad row does not stop the rest of the batch", async () => {
    const { deps, finish } = harness({ rows: [{ id: "s1", retry_count: 0 }, { id: "s2", retry_count: 0 }] });
    let n = 0;
    deps.payload = async () => {
      if (n++ === 0) throw new Error("db hiccup");
      return payload;
    };
    expect(await runSyncBatch(20, deps)).toEqual({ claimed: 2, sent: 1, retrying: 1, failed: 0 });
    expect(finish).toHaveBeenNthCalledWith(1, "s1", false, true, "Error");
    expect(finish).toHaveBeenNthCalledWith(2, "s2", true, false, "fake: 1 days");
  });
});

describe("parseOtaWorkerSecret", () => {
  it("is required in production", () => {
    expect(() => parseOtaWorkerSecret({ NODE_ENV: "production" })).toThrow("OTA_WORKER_SECRET is required in production.");
  });

  it("must be at least 32 characters", () => {
    expect(() => parseOtaWorkerSecret({ NODE_ENV: "production", OTA_WORKER_SECRET: "short" })).toThrow("at least 32 characters");
    expect(() => parseOtaWorkerSecret({ OTA_WORKER_SECRET: "short" })).toThrow("at least 32 characters");
  });

  it("returns a good secret", () => {
    const secret = "a".repeat(40);
    expect(parseOtaWorkerSecret({ NODE_ENV: "production", OTA_WORKER_SECRET: ` ${secret} ` })).toBe(secret);
  });

  it("has a development default outside production", () => {
    expect(parseOtaWorkerSecret({}).length).toBeGreaterThanOrEqual(32);
  });
});
