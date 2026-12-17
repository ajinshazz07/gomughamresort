import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { fakeCheckoutResponse } from "@/features/payments/services/fake-checkout";
import { createFakeProvider } from "@/features/payments/services/fake.provider";

const fakeEnv = { PAYMENT_PROVIDER: "fake" as const, RAZORPAY_KEY_ID: "rzp_test_fake", RAZORPAY_KEY_SECRET: "fake_key_secret", RAZORPAY_WEBHOOK_SECRET: "w" };
const orderId = "order_fake_0123456789abcdef";

describe("fakeCheckoutResponse (the dev-only test payment)", () => {
  it("builds the fake payment id and a checkout signature the fake provider accepts", () => {
    const ok = fakeCheckoutResponse(fakeEnv, orderId, "ok");
    expect(ok.paymentId).toBe("pay_fake_0123456789abcdef_ok");
    expect(ok.signature).toBe(createHmac("sha256", "fake_key_secret").update(`${orderId}|${ok.paymentId}`).digest("hex"));
    const provider = createFakeProvider({ keyId: "k", keySecret: "fake_key_secret", webhookSecret: "w" }, async () => 100);
    expect(provider.checkoutSignatureOk(orderId, ok.paymentId, ok.signature)).toBe(true);
    expect(fakeCheckoutResponse(fakeEnv, orderId, "fail").paymentId).toBe("pay_fake_0123456789abcdef_fail");
  });

  it("refuses to sign anything for the real provider", () => {
    const real = { ...fakeEnv, PAYMENT_PROVIDER: "razorpay" as const, RAZORPAY_KEY_SECRET: "real_secret" };
    expect(() => fakeCheckoutResponse(real, orderId, "ok")).toThrow("Test payments are only for the test payment provider.");
    expect(() => fakeCheckoutResponse(real, "order_RealRazorpay1", "ok")).toThrow();
  });

  it("refuses an order id that isn't a fake order", () => {
    expect(() => fakeCheckoutResponse(fakeEnv, "order_RealRazorpay1", "ok")).toThrow();
    expect(() => fakeCheckoutResponse(fakeEnv, "order_fake_xyz", "ok")).toThrow();
    expect(() => fakeCheckoutResponse(fakeEnv, `${orderId}_ok`, "ok")).toThrow();
  });
});
