/** Never put a secret, a request body or a response body in `message`. */
export class OtaPayloadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OtaPayloadError";
  }
}

export class OtaConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OtaConfigError";
  }
}
