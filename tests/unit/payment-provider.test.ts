import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PaymentProviderError } from "@/features/payments/services/provider";
import { createRazorpayProvider } from "@/features/payments/services/razorpay.provider";
import { createFakeProvider } from "@/features/payments/services/fake.provider";

const cfg = { keyId: "rzp_test_abc", keySecret: "super_key_secret", webhookSecret: "super_webhook_secret" };
const hmac = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest("hex");

afterEach(() => vi.unstubAllGlobals());

describe("signatures (razorpay)", () => {
  const p = createRazorpayProvider(cfg);
  const good = hmac(cfg.keySecret, "order_1|pay_1");

  it("accepts the checkout signature", () => expect(p.checkoutSignatureOk("order_1", "pay_1", good)).toBe(true));
  it("rejects a changed byte, wrong length, empty, other order", () => {
    expect(p.checkoutSignatureOk("order_1", "pay_1", good.replace(/.$/, good.endsWith("0") ? "1" : "0"))).toBe(false);
    expect(p.checkoutSignatureOk("order_1", "pay_1", good.slice(0, -2))).toBe(false);
    expect(p.checkoutSignatureOk("order_1", "pay_1", "")).toBe(false);
    expect(p.checkoutSignatureOk("order_2", "pay_1", good)).toBe(false);
  });
  it("webhook signature uses the webhook secret over the raw body", () => {
    const body = '{"event":"payment.captured"}';
    const sig = hmac(cfg.webhookSecret, body);
    expect(p.webhookSignatureOk(body, sig)).toBe(true);
    expect(p.webhookSignatureOk(body + " ", sig)).toBe(false);
    expect(p.webhookSignatureOk(body, hmac(cfg.keySecret, body))).toBe(false);
    expect(p.webhookSignatureOk(body, "")).toBe(false);
    expect(p.webhookSignatureOk(body, sig + "00")).toBe(false);
  });
});

describe("razorpay calls", () => {
  it("createOrder sends integer paise, INR and Basic auth", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: "order_9" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const out = await createRazorpayProvider(cfg).createOrder({ amountMinor: 123450, receipt: "KR-1", notes: { a: "b" } });
    expect(out).toEqual({ orderId: "order_9" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.razorpay.com/v1/orders");
    expect(init.method).toBe("POST");
    const body = JSON.parse(init.body as string);
    expect(body).toEqual({ amount: 123450, currency: "INR", receipt: "KR-1", notes: { a: "b" } });
    expect(Number.isInteger(body.amount)).toBe(true);
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Basic " + Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString("base64"),
    );
  });

  it("a 400 throws PaymentProviderError without the secret or the request body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: { code: "BAD_REQUEST_ERROR", description: "echo super_key_secret" } }), { status: 400 })),
    );
    const err = await createRazorpayProvider(cfg)
      .createOrder({ amountMinor: 777, receipt: "RCPT-SECRET-BODY", notes: {} })
      .catch((e) => e);
    expect(err).toBeInstanceOf(PaymentProviderError);
    expect(err.message).toContain("400");
    expect(err.message).toContain("BAD_REQUEST_ERROR");
    for (const bad of [cfg.keySecret, cfg.keyId, "RCPT-SECRET-BODY", "777", "Basic"]) expect(err.message).not.toContain(bad);
  });

  it("fetchPayment maps the fields", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ id: "pay_1", order_id: "order_1", status: "captured", amount: 5000, currency: "INR", method: "upi" }), { status: 200 })),
    );
    expect(await createRazorpayProvider(cfg).fetchPayment("pay_1")).toEqual({
      id: "pay_1", orderId: "order_1", status: "captured", amountMinor: 5000, currency: "INR", method: "upi",
    });
  });

  it("paymentsForOrder, capture and refund use the right endpoints", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      new Response(
        JSON.stringify(
          url.includes("/payments") && url.includes("/orders/")
            ? { items: [{ id: "pay_1", order_id: "o", status: "authorized", amount: 1, currency: "INR", method: null }] }
            : url.endsWith("/refund")
              ? { id: "rfnd_1", status: "processed" }
              : { id: "pay_1", order_id: "o", status: "captured", amount: 1, currency: "INR" },
        ),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const p = createRazorpayProvider(cfg);
    expect((await p.paymentsForOrder("o"))[0].status).toBe("authorized");
    expect((await p.capture("pay_1", 1)).status).toBe("captured");
    expect(await p.refund("pay_1", 1, {})).toEqual({ refundId: "rfnd_1", status: "processed" });
    const urls = fetchMock.mock.calls.map((c) => (c as unknown as [string])[0]);
    expect(urls).toEqual([
      "https://api.razorpay.com/v1/orders/o/payments",
      "https://api.razorpay.com/v1/payments/pay_1/capture",
      "https://api.razorpay.com/v1/payments/pay_1/refund",
    ]);
  });
});

describe("razorpay refundsForPayment", () => {
  it("lists a payment's refunds with their status and our refund id from the notes", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          items: [
            { id: "rfnd_1", amount: 10000, status: "processed", notes: { refund_id: "11111111-1111-4111-8111-111111111111" } },
            { id: "rfnd_2", amount: 500, status: "pending", notes: [] },
            { id: "rfnd_3", amount: 700, status: "failed", notes: { refund_id: 5 } },
          ],
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    expect(await createRazorpayProvider(cfg).refundsForPayment("pay_1")).toEqual([
      { id: "rfnd_1", status: "processed", amountMinor: 10000, ourRefundId: "11111111-1111-4111-8111-111111111111" },
      { id: "rfnd_2", status: "pending", amountMinor: 500, ourRefundId: null },
      { id: "rfnd_3", status: "failed", amountMinor: 700, ourRefundId: null },
    ]);
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe("https://api.razorpay.com/v1/payments/pay_1/refunds?count=100");
  });
});

describe("fake provider", () => {
  const amounts: Record<string, number> = { "order_fake_0123456789abcdef": 9900 };
  const p = createFakeProvider(
    { keyId: "rzp_test_fake", keySecret: "fake_key_secret", webhookSecret: "fake_webhook_secret" },
    async (orderId) => amounts[orderId] ?? null,
    async (paymentId) => (paymentId === "pay_fake_0123456789abcdef_ok" ? [{ id: "r-1", providerRefundId: null, amountMinor: 300 }] : []),
  );

  it("creates ids in the documented shape", async () => {
    const { orderId } = await p.createOrder({ amountMinor: 1, receipt: "r", notes: {} });
    expect(orderId).toMatch(/^order_fake_[0-9a-f]{16}$/);
  });
  it("fetchPayment reads the amount and status from the id", async () => {
    const ok = await p.fetchPayment("pay_fake_0123456789abcdef_ok");
    expect(ok).toMatchObject({ orderId: "order_fake_0123456789abcdef", status: "captured", amountMinor: 9900, currency: "INR" });
    expect((await p.fetchPayment("pay_fake_0123456789abcdef_fail")).status).toBe("failed");
    await expect(p.fetchPayment("pay_fake_ffffffffffffffff_ok")).rejects.toBeInstanceOf(PaymentProviderError);
  });
  it("paymentsForOrder returns one captured payment, or none for an unknown order", async () => {
    expect(await p.paymentsForOrder("order_fake_0123456789abcdef")).toEqual([
      { id: "pay_fake_0123456789abcdef_ok", orderId: "order_fake_0123456789abcdef", status: "captured", amountMinor: 9900, currency: "INR", method: "fake" },
    ]);
    expect(await p.paymentsForOrder("order_fake_ffffffffffffffff")).toEqual([]);
  });
  it("capture returns captured; refund is processed", async () => {
    expect((await p.capture("pay_fake_0123456789abcdef_ok", 9900)).status).toBe("captured");
    const r = await p.refund("pay_fake_0123456789abcdef_ok", 1, {});
    expect(r.refundId).toMatch(/^rfnd_fake_[0-9a-f]+$/);
    expect(r.status).toBe("processed");
  });
  it("refundsForPayment reports every refund it was asked for as processed", async () => {
    expect(await p.refundsForPayment("pay_fake_0123456789abcdef_ok")).toEqual([
      { id: "rfnd_fake_r-1", status: "processed", amountMinor: 300, ourRefundId: "r-1" },
    ]);
    expect(await p.refundsForPayment("pay_fake_ffffffffffffffff_ok")).toEqual([]);
  });
  it("signatures use the fake secrets", () => {
    const sig = hmac("fake_key_secret", "o|p");
    expect(p.checkoutSignatureOk("o", "p", sig)).toBe(true);
    expect(p.webhookSignatureOk("x", hmac("fake_webhook_secret", "x"))).toBe(true);
  });
});
