import { FakeAdapter } from "./fake.adapter";
import type { ChannelManagerAdapter } from "./ota-adapter.interface";
import { OtaConfigError } from "./ota-errors";

const SECRET_NAME = /^OTA_[A-Z0-9_]{1,60}$/;

export function adapterFor(provider: string): ChannelManagerAdapter {
  if (provider === "fake") {
    // VERCEL_ENV is only set on Vercel; NODE_ENV also covers other hosts such as Hostinger.
    if (process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production") {
      throw new OtaConfigError("The fake channel manager cannot run in production.");
    }
    return new FakeAdapter();
  }
  throw new OtaConfigError(`Unknown channel manager: ${provider}`);
}

/** Credentials are never stored in the database: a connection names a server environment variable. */
export function connectionSecret(ref: string): string {
  if (!SECRET_NAME.test(ref)) throw new OtaConfigError("Secret name must look like OTA_EXAMPLE_SECRET.");
  const value = process.env[ref];
  if (!value) throw new OtaConfigError(`Secret ${ref} is not set.`);
  return value;
}
