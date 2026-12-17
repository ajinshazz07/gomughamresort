import "server-only";
import { z } from "zod";

const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  return serverEnvSchema.parse({
    SUPABASE_SERVICE_ROLE_KEY: source.SUPABASE_SERVICE_ROLE_KEY?.trim() || source.SUPABASE_SECRET_KEY?.trim(),
  });
}

export function serverEnv(): ServerEnv {
  return parseServerEnv({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  });
}

export type PaymentEnv = {
  PAYMENT_PROVIDER: "razorpay" | "fake";
  RAZORPAY_KEY_ID: string;
  RAZORPAY_KEY_SECRET: string;
  RAZORPAY_WEBHOOK_SECRET: string;
};

const FAKE_DEFAULTS = {
  RAZORPAY_KEY_ID: "rzp_test_fake",
  RAZORPAY_KEY_SECRET: "fake_key_secret",
  RAZORPAY_WEBHOOK_SECRET: "fake_webhook_secret",
};

/** Payment settings. Separate from serverEnv() so the rest of the server runs without Razorpay keys. */
export function parsePaymentEnv(source: Record<string, string | undefined>): PaymentEnv {
  const production = source.NODE_ENV === "production";
  const raw = source.PAYMENT_PROVIDER?.trim() || (production ? "razorpay" : "fake");
  if (raw !== "razorpay" && raw !== "fake") {
    throw new Error("PAYMENT_PROVIDER must be 'razorpay' or 'fake'.");
  }
  if (raw === "fake") {
    if (production) throw new Error("The fake payment provider can't be used in production.");
    return { PAYMENT_PROVIDER: "fake", ...FAKE_DEFAULTS };
  }
  const missing = (["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"] as const).filter(
    (k) => !source[k]?.trim(),
  );
  if (missing.length) throw new Error(`Missing payment settings: ${missing.join(", ")}.`);
  return {
    PAYMENT_PROVIDER: "razorpay",
    RAZORPAY_KEY_ID: source.RAZORPAY_KEY_ID!.trim(),
    RAZORPAY_KEY_SECRET: source.RAZORPAY_KEY_SECRET!.trim(),
    RAZORPAY_WEBHOOK_SECRET: source.RAZORPAY_WEBHOOK_SECRET!.trim(),
  };
}

export function paymentEnv(): PaymentEnv {
  return parsePaymentEnv({
    NODE_ENV: process.env.NODE_ENV,
    PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER,
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,
  });
}

const DEV_OTA_WORKER_SECRET = "dev-only-ota-worker-secret-not-for-production";

/** The shared secret the database cron sends to POST /api/ota/worker. Required (32+ characters) in production. */
export function parseOtaWorkerSecret(source: Record<string, string | undefined>): string {
  const value = source.OTA_WORKER_SECRET?.trim();
  if (!value) {
    if (source.NODE_ENV === "production") throw new Error("OTA_WORKER_SECRET is required in production.");
    return DEV_OTA_WORKER_SECRET;
  }
  if (value.length < 32) throw new Error("OTA_WORKER_SECRET must be at least 32 characters.");
  return value;
}

export function otaWorkerSecret(): string {
  return parseOtaWorkerSecret({ NODE_ENV: process.env.NODE_ENV, OTA_WORKER_SECRET: process.env.OTA_WORKER_SECRET });
}
