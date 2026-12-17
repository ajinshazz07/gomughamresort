import { createHmac, timingSafeEqual } from "node:crypto";

export function hmacHex(secret: string, data: string): string {
  return createHmac("sha256", secret).update(data).digest("hex");
}

/** Constant-time compare of two hex strings; a different length is false. */
export function safeEqualHex(expected: string, given: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(given, "utf8");
  if (a.length !== b.length || b.length === 0) return false;
  return timingSafeEqual(a, b);
}

export function checkoutSignatureOk(keySecret: string, orderId: string, paymentId: string, signature: string) {
  return safeEqualHex(hmacHex(keySecret, `${orderId}|${paymentId}`), signature);
}

export function webhookSignatureOk(webhookSecret: string, rawBody: string, signature: string) {
  return safeEqualHex(hmacHex(webhookSecret, rawBody), signature);
}
