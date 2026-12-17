import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  user: { id: "user-1" } as { id: string } | null,
  under: vi.fn<(key: string, max: number) => Promise<boolean>>(async () => true),
  startPayment: vi.fn(),
  verifyCheckout: vi.fn(),
}));

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/server/supabase/server", () => ({ createClient: vi.fn(async () => ({})) }));
vi.mock("@/features/auth/services/session", () => ({ getCurrentUser: vi.fn(async () => m.user), ForbiddenError: class extends Error {} }));
vi.mock("@/server/security/rate-limit", () => ({ underRateLimit: m.under }));
vi.mock("@/features/payments/services/payments.service", async (importActual) => ({
  ...(await importActual<typeof import("@/features/payments/services/payments.service")>()),
  startPayment: m.startPayment,
  verifyCheckout: m.verifyCheckout,
}));

const { startPaymentAction, verifyPaymentAction, fakePaymentAction } = await import("@/app/(website)/my-bookings/[reference]/pay-actions");

const bookingId = "6f1c2d3e-4a5b-4c6d-8e7f-0123456789ab";
const orderId = "order_fake_0123456789abcdef";
const TOO_MANY = { ok: false, error: "Too many payment attempts. Try again in a minute." };

beforeEach(() => {
  m.user = { id: "user-1" };
  m.under.mockReset().mockResolvedValue(true);
  m.startPayment.mockReset().mockResolvedValue({ orderId });
  m.verifyCheckout.mockReset().mockResolvedValue({ status: "confirmed" });
});

describe("pay actions are rate-limited like /api/payments", () => {
  it("startPaymentAction: 20 a minute per guest", async () => {
    await startPaymentAction(bookingId);
    expect(m.under).toHaveBeenCalledWith("pay-order:user-1", 20);
    m.under.mockResolvedValue(false);
    expect(await startPaymentAction(bookingId)).toEqual(TOO_MANY);
    expect(m.startPayment).toHaveBeenCalledTimes(1);
  });

  it("verifyPaymentAction: 30 a minute per guest", async () => {
    const input = { bookingId, orderId, paymentId: "pay_1", signature: "sig" };
    await verifyPaymentAction(input);
    expect(m.under).toHaveBeenCalledWith("pay-verify:user-1", 30);
    m.under.mockResolvedValue(false);
    expect(await verifyPaymentAction(input)).toEqual(TOO_MANY);
    expect(m.verifyCheckout).toHaveBeenCalledTimes(1);
  });

  it("fakePaymentAction goes through the same verify limit", async () => {
    m.under.mockResolvedValue(false);
    expect(await fakePaymentAction({ bookingId, orderId, outcome: "ok" })).toEqual(TOO_MANY);
    expect(m.under).toHaveBeenCalledWith("pay-verify:user-1", 30);
    expect(m.verifyCheckout).not.toHaveBeenCalled();
  });
});

describe("fakePaymentAction checks the session before signing anything", () => {
  it("signed out: asks to sign in, without signing (even for an order it couldn't sign)", async () => {
    m.user = null;
    const sign = { ok: false, error: "Sign in to pay for your booking." };
    expect(await fakePaymentAction({ bookingId, orderId: "order_not_fake", outcome: "ok" })).toEqual(sign);
    expect(await fakePaymentAction({ bookingId, orderId, outcome: "ok" })).toEqual(sign);
    expect(m.under).not.toHaveBeenCalled();
    expect(m.verifyCheckout).not.toHaveBeenCalled();
  });
});
