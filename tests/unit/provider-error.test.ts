import { describe, expect, it } from "vitest";
import { PaymentProviderError, providerFailureLog } from "@/features/payments/services/provider-error";

describe("providerFailureLog", () => {
  it("includes Razorpay's status and error code", () => {
    expect(providerFailureLog(new PaymentProviderError("Razorpay returned 401 (BAD_REQUEST_ERROR).", 401, "BAD_REQUEST_ERROR"))).toBe(
      "payment provider call failed: Razorpay returned 401 (BAD_REQUEST_ERROR).",
    );
  });

  it("names other errors by type only, never their message", () => {
    expect(providerFailureLog(new TypeError("secret rzp_test_abc in a message"))).toBe("payment provider call failed: TypeError");
    expect(providerFailureLog("oops")).toBe("payment provider call failed: unknown error");
  });
});
