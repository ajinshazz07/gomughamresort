/** Never put a key, a request body or a response body in `message`. */
export class PaymentProviderError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "PaymentProviderError";
  }
}

/** The server log line for a failed provider call: Razorpay's status and code, but never another error's message. */
export function providerFailureLog(error: unknown): string {
  if (error instanceof PaymentProviderError) return `payment provider call failed: ${error.message}`;
  return `payment provider call failed: ${error instanceof Error ? error.name : "unknown error"}`;
}
