import { describe, expect, it } from "vitest";
import { parsePaymentEnv } from "@/shared/lib/env.server";

describe("parsePaymentEnv", () => {
  it("refuses the fake provider in production", () => {
    expect(() => parsePaymentEnv({ NODE_ENV: "production", PAYMENT_PROVIDER: "fake" })).toThrow(
      "The fake payment provider can't be used in production.",
    );
  });

  it("razorpay without a key secret throws", () => {
    expect(() =>
      parsePaymentEnv({
        PAYMENT_PROVIDER: "razorpay",
        RAZORPAY_KEY_ID: "rzp_test_x",
        RAZORPAY_WEBHOOK_SECRET: "w",
      }),
    ).toThrow();
  });

  it("razorpay without a webhook secret or key id throws", () => {
    expect(() =>
      parsePaymentEnv({ PAYMENT_PROVIDER: "razorpay", RAZORPAY_KEY_ID: "a", RAZORPAY_KEY_SECRET: "b" }),
    ).toThrow();
    expect(() =>
      parsePaymentEnv({ PAYMENT_PROVIDER: "razorpay", RAZORPAY_KEY_SECRET: "b", RAZORPAY_WEBHOOK_SECRET: "c" }),
    ).toThrow();
  });

  it("an unset provider in development is fake, with fake defaults", () => {
    expect(parsePaymentEnv({ NODE_ENV: "development" })).toEqual({
      PAYMENT_PROVIDER: "fake",
      RAZORPAY_KEY_ID: "rzp_test_fake",
      RAZORPAY_KEY_SECRET: "fake_key_secret",
      RAZORPAY_WEBHOOK_SECRET: "fake_webhook_secret",
    });
  });

  it("an unset provider in production is razorpay, and missing keys throw", () => {
    expect(() => parsePaymentEnv({ NODE_ENV: "production" })).toThrow();
    expect(
      parsePaymentEnv({
        NODE_ENV: "production",
        RAZORPAY_KEY_ID: "id",
        RAZORPAY_KEY_SECRET: "sec",
        RAZORPAY_WEBHOOK_SECRET: "wh",
      }).PAYMENT_PROVIDER,
    ).toBe("razorpay");
  });

  it("the error never contains a secret value", () => {
    try {
      parsePaymentEnv({ PAYMENT_PROVIDER: "razorpay", RAZORPAY_KEY_ID: "id", RAZORPAY_WEBHOOK_SECRET: "topsecretvalue" });
    } catch (e) {
      expect(String(e)).not.toContain("topsecretvalue");
    }
  });
});
