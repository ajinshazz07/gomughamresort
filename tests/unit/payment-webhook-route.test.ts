import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ handleWebhook: vi.fn() }));

vi.mock("@/features/payments/services/payments.service", () => ({ handleWebhook: m.handleWebhook }));
vi.mock("@/features/bookings/services/booking-api", () => ({ NO_STORE: { "Cache-Control": "no-store" } }));

const { POST } = await import("@/app/api/payments/webhook/route");

const deliver = () =>
  POST(
    new Request("http://localhost/api/payments/webhook", {
      method: "POST",
      headers: { "x-razorpay-signature": "sig-value", "x-razorpay-event-id": "evt_1" },
      body: '{"email":"guest@example.com"}',
    }),
  );

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  m.handleWebhook.mockReset();
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe("payment webhook route logging", () => {
  it.each([
    [400, "invalid_signature"],
    [503, "retry"],
  ])("logs a delivery answered %i, without the body or signature", async (status, outcome) => {
    m.handleWebhook.mockResolvedValue({ status, outcome });
    const res = await deliver();
    expect(res.status).toBe(status);
    expect(warn.mock.calls).toEqual([[`payment webhook rejected: ${status} ${outcome}`]]);
  });

  it("logs nothing for an accepted delivery", async () => {
    m.handleWebhook.mockResolvedValue({ status: 200, outcome: "confirmed" });
    await deliver();
    expect(warn).not.toHaveBeenCalled();
  });
});
