import { expect, test } from "@playwright/test";
import { callWorker, createTestConnection, mapRoom, otaEvent, sendOtaWebhook, syncRows } from "./helpers/ota";
import { auditRows, createTestRoomType, resortDate, shortId } from "./helpers/rooms";
import { loginAsStaff } from "./helpers/staff";
import { serviceClient } from "./helpers/supabase-admin";

test.describe("admin OTA page", () => {
  test("an admin creates a connection and a mapping, and both are audited", async ({ page }) => {
    const admin = await loginAsStaff(page, "admin");
    const rt = await createTestRoomType({ rooms: 2, rateDays: 0 });
    const name = `UI CM ${shortId()}`;

    await page.goto("/admin/ota");
    const form = page.getByRole("form", { name: "Add connection" });
    await form.getByLabel("Name", { exact: true }).fill(name);
    await form.getByLabel("Provider").fill("fake");
    await form.getByLabel("Property ID").fill(`UI-PROP-${shortId()}`);
    await form.getByLabel("Secret name").fill("not a valid name");
    await form.getByRole("button", { name: "Add connection" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Secret name must look like OTA_EXAMPLE_SECRET." })).toBeVisible();
    await form.getByLabel("Secret name").fill("OTA_FAKE_SECRET");
    await form.getByRole("button", { name: "Add connection" }).click();
    await expect(page.getByRole("table", { name: "Connections" })).toContainText(name);

    await page.goto("/admin/ota?tab=mappings");
    const mapForm = page.getByRole("form", { name: "Add mapping" });
    await mapForm.getByLabel("Connection").selectOption({ label: name });
    await mapForm.getByLabel("Rate plan").selectOption({ label: `${rt.name} · Room only` });
    await mapForm.getByLabel("External room ID").fill("UI-R1");
    await mapForm.getByLabel("External rate ID").fill("UI-P1");
    await mapForm.getByRole("button", { name: "Add mapping" }).click();
    const row = page.getByRole("table", { name: "Mappings" }).getByRole("row").filter({ hasText: rt.name });
    await expect(row).toContainText("UI-R1");

    await mapForm.getByLabel("Connection").selectOption({ label: name });
    await mapForm.getByLabel("Rate plan").selectOption({ label: `${rt.name} · Room only` });
    await mapForm.getByLabel("External room ID").fill("UI-R1");
    await mapForm.getByLabel("External rate ID").fill("UI-P1");
    await mapForm.getByRole("button", { name: "Add mapping" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "This mapping already exists." })).toBeVisible();

    expect(await auditRows("ota.connection_created", admin.id)).toHaveLength(1);
    expect(await auditRows("ota.mapping_created", admin.id)).toHaveLength(1);
  });

  test("a manager sees the tables but no connection or mapping forms", async ({ page }) => {
    await loginAsStaff(page, "manager");
    const conn = await createTestConnection();
    await page.goto("/admin/ota");
    await expect(page.getByRole("table", { name: "Connections" })).toContainText(conn.propertyId);
    await expect(page.getByRole("button", { name: "Sync now" }).first()).toBeVisible();
    await expect(page.getByRole("form", { name: "Add connection" })).toHaveCount(0);
    await page.goto("/admin/ota?tab=mappings");
    await expect(page.getByRole("table", { name: "Mappings" })).toBeVisible();
    await expect(page.getByRole("form", { name: "Add mapping" })).toHaveCount(0);
  });

  test("front desk is sent back to the dashboard", async ({ page }) => {
    await loginAsStaff(page, "front_desk");
    await page.goto("/admin/ota");
    await expect(page).toHaveURL(/\/admin\/dashboard\?error=forbidden$/);
  });

  test("a failed cancel-before-new event is retried after the new arrives", async ({ page, request }) => {
    await loginAsStaff(page, "manager");
    const rt = await createTestRoomType({ rooms: 2, rateFrom: 0, rateDays: 60 });
    const conn = await createTestConnection();
    await mapRoom(conn, rt.id, rt.ratePlanId, "R1", "P1");
    const reservation = `BC-${shortId()}`;
    const t = Date.now();
    const cancel = otaEvent({ kind: "cancelled", externalReservationId: reservation, occurredAt: new Date(t + 5000).toISOString() });
    expect((await sendOtaWebhook(request, conn, [cancel])).status()).toBe(200);

    await page.goto("/admin/ota?tab=events");
    const failed = page.getByRole("table", { name: "Events" }).getByRole("row").filter({ hasText: reservation }).filter({ hasText: "Reservation not found yet." });
    await expect(failed).toHaveCount(1);

    const created = otaEvent({ externalReservationId: reservation, occurredAt: new Date(t).toISOString(), checkIn: resortDate(10), checkOut: resortDate(12) });
    expect((await sendOtaWebhook(request, conn, [created])).status()).toBe(200);

    await page.goto("/admin/ota?tab=events");
    await page.getByRole("table", { name: "Events" }).getByRole("row").filter({ hasText: reservation }).filter({ hasText: "Reservation not found yet." })
      .getByRole("button", { name: "Retry" }).click();
    await expect(page.getByRole("status").filter({ hasText: /Event applied: Cancelled KR-[A-Z0-9]{6}\./ })).toBeVisible();
  });

  test("a failed sync row can be retried once the mapping is fixed", async ({ page, request }) => {
    await loginAsStaff(page, "manager");
    const rt = await createTestRoomType({ rooms: 1, rateDays: 0 });
    const conn = await createTestConnection();
    await mapRoom(conn, rt.id, rt.ratePlanId, "reject-R1", "P1");
    const db = serviceClient();
    const { error } = await db.from("ota_sync_logs").insert({ connection_id: conn.id, action: "availability", room_type_id: rt.id, date_from: resortDate(3), date_to: resortDate(4) });
    if (error) throw error;
    expect((await callWorker(request)).status()).toBe(200);
    expect((await syncRows(conn))[0]).toMatchObject({ status: "failed", response_summary: "fake: rejected" });

    await page.goto("/admin/ota?tab=sync");
    await page.getByRole("table", { name: "Sync log" }).getByRole("row").filter({ hasText: rt.name }).getByRole("button", { name: "Retry" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Retry queued." })).toBeVisible();
    expect((await syncRows(conn))[0]).toMatchObject({ status: "pending", retry_count: 0 });

    await db.from("ota_mappings").update({ external_room_id: "R1" }).eq("connection_id", conn.id);
    expect((await callWorker(request)).status()).toBe(200);
    expect((await syncRows(conn))[0]).toMatchObject({ status: "sent" });
  });

  test("Sync now queues the mapped room and rate updates", async ({ page }) => {
    await loginAsStaff(page, "manager");
    const rt = await createTestRoomType({ rooms: 2, rateFrom: 0, rateDays: 10 });
    const conn = await createTestConnection();
    await mapRoom(conn, rt.id, rt.ratePlanId, "R1", "P1");
    await page.goto("/admin/ota");
    await page.getByRole("table", { name: "Connections" }).getByRole("row").filter({ hasText: conn.propertyId }).getByRole("button", { name: "Sync now" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Sync queued: 2 updates." })).toBeVisible();
  });

  test("the secret's value never appears in the page", async ({ page }) => {
    await loginAsStaff(page, "admin");
    await createTestConnection();
    await page.goto("/admin/ota");
    await expect(page.getByRole("table", { name: "Connections" })).toBeVisible();
    expect(await page.content()).not.toContain(process.env.OTA_FAKE_SECRET!);
  });

  test("resuming a paused connection queues a full sync", async ({ page }) => {
    await loginAsStaff(page, "admin");
    const rt = await createTestRoomType({ rooms: 2, rateFrom: 0, rateDays: 10 });
    const conn = await createTestConnection({ status: "paused" });
    await mapRoom(conn, rt.id, rt.ratePlanId, "R1", "P1");
    expect(await syncRows(conn)).toHaveLength(0);
    await page.goto("/admin/ota");
    await page.getByRole("table", { name: "Connections" }).getByRole("row").filter({ hasText: conn.propertyId }).getByRole("button", { name: "Resume" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Connection resumed." })).toBeVisible();
    expect((await syncRows(conn)).length).toBeGreaterThan(0);
  });
});
