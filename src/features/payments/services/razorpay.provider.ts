import { PaymentProviderError } from "./provider-error";
import { checkoutSignatureOk, webhookSignatureOk } from "./signatures";
import type { PaymentProvider, PaymentProviderConfig, ProviderPayment } from "./provider";

const API = "https://api.razorpay.com/v1";
const TIMEOUT_MS = 10_000;
const STATUSES = ["created", "authorized", "captured", "refunded", "failed"] as const;

type RzpPayment = { id: string; order_id: string; status: string; amount: number; currency: string; method?: string | null };

function mapPayment(p: RzpPayment): ProviderPayment {
  const status = (STATUSES as readonly string[]).includes(p.status) ? (p.status as ProviderPayment["status"]) : "failed";
  return { id: p.id, orderId: p.order_id, status, amountMinor: p.amount, currency: p.currency, method: p.method ?? null };
}

export function createRazorpayProvider(cfg: PaymentProviderConfig): PaymentProvider {
  const auth = "Basic " + Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString("base64");

  async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${API}${path}`, {
        method,
        headers: { Authorization: auth, "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
    } catch {
      throw new PaymentProviderError("Could not reach Razorpay (network error or timeout).");
    }
    if (!res.ok) {
      let code: string | undefined;
      try {
        const j = (await res.json()) as { error?: { code?: unknown } };
        if (typeof j.error?.code === "string" && /^[A-Z_]{1,64}$/.test(j.error.code)) code = j.error.code;
      } catch {
        /* no JSON body */
      }
      throw new PaymentProviderError(`Razorpay returned ${res.status}${code ? ` (${code})` : ""}.`, res.status, code);
    }
    return (await res.json()) as T;
  }

  return {
    name: "razorpay",
    keyId: cfg.keyId,
    async createOrder({ amountMinor, receipt, notes }) {
      const o = await call<{ id: string }>("POST", "/orders", { amount: amountMinor, currency: "INR", receipt, notes });
      return { orderId: o.id };
    },
    async fetchPayment(paymentId) {
      return mapPayment(await call<RzpPayment>("GET", `/payments/${encodeURIComponent(paymentId)}`));
    },
    async paymentsForOrder(orderId) {
      const r = await call<{ items: RzpPayment[] }>("GET", `/orders/${encodeURIComponent(orderId)}/payments`);
      return r.items.map(mapPayment);
    },
    async capture(paymentId, amountMinor) {
      return mapPayment(
        await call<RzpPayment>("POST", `/payments/${encodeURIComponent(paymentId)}/capture`, { amount: amountMinor, currency: "INR" }),
      );
    },
    async refund(paymentId, amountMinor, notes) {
      const r = await call<{ id: string; status: string }>("POST", `/payments/${encodeURIComponent(paymentId)}/refund`, {
        amount: amountMinor,
        notes,
      });
      const status = r.status === "processed" || r.status === "failed" ? r.status : "pending";
      return { refundId: r.id, status };
    },
    async refundsForPayment(paymentId) {
      type RzpRefund = { id: string; amount: number; status: string; notes?: Record<string, unknown> | unknown[] | null };
      const r = await call<{ items: RzpRefund[] }>("GET", `/payments/${encodeURIComponent(paymentId)}/refunds?count=100`);
      return r.items.map((f) => {
        const note = f.notes && !Array.isArray(f.notes) ? f.notes.refund_id : undefined;
        return {
          id: f.id,
          status: f.status === "processed" || f.status === "failed" ? f.status : "pending",
          amountMinor: f.amount,
          ourRefundId: typeof note === "string" ? note : null,
        };
      });
    },
    checkoutSignatureOk: (orderId, paymentId, signature) => checkoutSignatureOk(cfg.keySecret, orderId, paymentId, signature),
    webhookSignatureOk: (rawBody, signature) => webhookSignatureOk(cfg.webhookSecret, rawBody, signature),
  };
}
