import { expect, test } from "@playwright/test";
import { createTestCustomerSession, holdViaApi } from "./helpers/bookings";
import { callWorker, createTestConnection, drainWorker, mapRoom, staffAccessToken, syncRows, type TestConnection } from "./helpers/ota";
import { auditRows, createTestRoomType, resortDate, shortId } from "./helpers/rooms";
import { serviceClient } from "./helpers/supabase-admin";

test.describe("OTA outbound worker", () => {
  test("a website booking on a mapped room type is pushed with the reduced availability", async ({ request }) => {
    const rt = await createTestRoomType({ rooms: 3, rateFrom: 0, rateDays: 60 });
    const conn = await createTestConnection();
    await mapRoom(conn, rt.id, rt.ratePlanId, "R1", "P1");
    await drainWorker(request);

    const me = await createTestCustomerSession();
    const held = await holdViaApi(request, me.accessToken, {
      ratePlanId: rt.ratePlanId, checkIn: resortDate(5), checkOut: resortDate(7), adults: 2, children: 0, rooms: 1,
    });
    expect(held.status()).toBe(201);
    expect((await syncRows(conn)).filter((r) => r.status === "pending")).toHaveLength(1);

    const res = await callWorker(request);
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ claimed: expect.any(Number), sent: expect.any(Number), retrying: 0, failed: 0 });

    const [row] = await syncRows(conn);
    expect(row).toMatchObject({ action: "availability", status: "sent", date_from: resortDate(5), date_to: resortDate(6) });
    const sent = row.request_summary as { days: { date: string; available: number }[]; propertyExternalId: string };
    expect(sent.propertyExternalId).toBe(conn.propertyId);
    expect(sent.days).toEqual([{ date: resortDate(5), available: 2 }, { date: resortDate(6), available: 2 }]);
    expect(row.response_summary).toBe("fake: 2 days");
  });

  test("the worker needs the shared secret", async ({ request }) => {
    expect((await callWorker(request, null)).status()).toBe(401);
    expect((await callWorker(request, "not-the-secret")).status()).toBe(401);
    expect((await callWorker(request, "")).status()).toBe(401);
  });

  test("failed pushes back off and stop after 8", async ({ request }) => {
    const rt = await createTestRoomType({ rooms: 1, rateDays: 0 });
    const conn = await createTestConnection();
    await mapRoom(conn, rt.id, rt.ratePlanId, "fail-R1", "P1");
    const { data: row, error } = await serviceClient()
      .from("ota_sync_logs")
      .insert({ connection_id: conn.id, action: "availability", room_type_id: rt.id, date_from: resortDate(3), date_to: resortDate(4) })
      .select("id")
      .single();
    if (error || !row) throw error ?? new Error("insert failed");

    for (let run = 1; run <= 9; run++) {
      expect((await callWorker(request)).status()).toBe(200);
      const [now] = await syncRows(conn);
      if (run < 9) {
        expect(now).toMatchObject({ status: "pending", retry_count: run });
        // backed off: not due yet, so an immediate second run leaves it alone
        await serviceClient().from("ota_sync_logs").update({ next_attempt_at: new Date().toISOString() }).eq("id", row.id);
      }
    }
    const [final] = await syncRows(conn);
    expect(final).toMatchObject({ status: "failed", retry_count: 8, response_summary: "fake: channel manager unavailable" });
  });

  test("concurrent workers claim disjoint rows", async ({ request }) => {
    const rt = await createTestRoomType({ rooms: 1, rateDays: 0 });
    const db = serviceClient();
    const run = shortId();
    const { data: conns, error } = await db
      .from("ota_connections")
      .insert(Array.from({ length: 30 }, (_, i) => ({
        provider: "fake", name: `Bulk ${run} ${i}`, property_external_id: `BULK-${run}-${i}`, secret_reference: "OTA_FAKE_SECRET",
      })))
      .select("id");
    if (error || !conns) throw error ?? new Error("connections insert failed");
    await drainWorker(request);
    const { error: rowsError } = await db.from("ota_sync_logs").insert(
      conns.map((c) => ({ connection_id: c.id, action: "availability", room_type_id: rt.id, date_from: resortDate(1), date_to: resortDate(2) })),
    );
    if (rowsError) throw rowsError;

    const responses = await Promise.all([callWorker(request), callWorker(request), callWorker(request)]);
    const bodies = await Promise.all(responses.map((r) => r.json()));
    expect(bodies.reduce((sum, b) => sum + b.sent, 0)).toBe(30);
    expect(bodies.reduce((sum, b) => sum + b.claimed, 0)).toBe(30);

    const { data: rows } = await db.from("ota_sync_logs").select("status").in("connection_id", conns.map((c) => c.id));
    expect(rows).toHaveLength(30);
    expect(rows!.every((r) => r.status === "sent")).toBe(true);
  });
});

test.describe("manual sync", () => {
  async function connectionWithMapping(): Promise<TestConnection> {
    const rt = await createTestRoomType({ rooms: 2, rateFrom: 0, rateDays: 400 });
    const conn = await createTestConnection();
    await mapRoom(conn, rt.id, rt.ratePlanId, "R1", "P1");
    return conn;
  }
  const post = (request: Parameters<typeof callWorker>[0], token: string | null, connectionId: string) =>
    request.post("/api/admin/ota/sync", { headers: token ? { Authorization: `Bearer ${token}` } : {}, data: { connectionId } });

  test("signed out gives 401, front desk gives 403", async ({ request }) => {
    const conn = await connectionWithMapping();
    expect((await post(request, null, conn.id)).status()).toBe(401);
    const front = await staffAccessToken("front_desk");
    expect((await post(request, front.accessToken, conn.id)).status()).toBe(403);
    expect(await syncRows(conn)).toHaveLength(0);
  });

  test("a manager queues a full sync, it is audited, and one batch runs", async ({ request }) => {
    const conn = await connectionWithMapping();
    await drainWorker(request);
    const manager = await staffAccessToken("manager");
    const res = await post(request, manager.accessToken, conn.id);
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ queued: 2, claimed: expect.any(Number), sent: expect.any(Number), retrying: 0, failed: 0 });

    const rows = await syncRows(conn);
    expect(rows.map((r) => `${r.action}:${r.status}`).sort()).toEqual(["availability:sent", "rates:sent"]);
    const audit = await auditRows("ota.sync_requested", manager.id);
    expect(audit).toEqual([expect.objectContaining({ entity_id: conn.id, metadata: { queued: 2 } })]);
  });

  test("a body without a connection id is a 400", async ({ request }) => {
    const manager = await staffAccessToken("manager");
    const res = await request.post("/api/admin/ota/sync", { headers: { Authorization: `Bearer ${manager.accessToken}` }, data: {} });
    expect(res.status()).toBe(400);
  });
});
