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
