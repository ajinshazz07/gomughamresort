import { describe, expect, it } from "vitest";
import { parsePublicEnv } from "@/shared/lib/env";
import { parseServerEnv } from "@/shared/lib/env.server";

const site = "http://localhost:3000";

describe("parsePublicEnv", () => {
  it("throws when NEXT_PUBLIC_SUPABASE_URL is missing", () => {
    expect(() =>
      parsePublicEnv({ NEXT_PUBLIC_SUPABASE_ANON_KEY: "k", NEXT_PUBLIC_SITE_URL: site }),
    ).toThrow();
  });

  it("rejects a non-URL supabase url", () => {
    expect(() =>
      parsePublicEnv({
        NEXT_PUBLIC_SUPABASE_URL: "nope",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "k",
        NEXT_PUBLIC_SITE_URL: site,
      }),
    ).toThrow();
  });

  it("returns the three public values when valid", () => {
    expect(
      parsePublicEnv({
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
        NEXT_PUBLIC_SITE_URL: site,
      }),
    ).toEqual({
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
      NEXT_PUBLIC_SITE_URL: site,
    });
  });

  it("accepts NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY as the public key", () => {
    expect(
      parsePublicEnv({
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
        NEXT_PUBLIC_SITE_URL: site,
      }),
    ).toEqual({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_test",
      NEXT_PUBLIC_SITE_URL: site,
    });
  });
});

describe("parseServerEnv", () => {
  it("never reads the service role key from a NEXT_PUBLIC_ name", () => {
    expect(() => parseServerEnv({ NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY: "x" })).toThrow();
    expect(() => parseServerEnv({ NEXT_PUBLIC_SUPABASE_SECRET_KEY: "x" })).toThrow();
  });

  it("reads SUPABASE_SERVICE_ROLE_KEY", () => {
    expect(parseServerEnv({ SUPABASE_SERVICE_ROLE_KEY: "svc" })).toEqual({
      SUPABASE_SERVICE_ROLE_KEY: "svc",
    });
  });

  it("accepts SUPABASE_SECRET_KEY as the server secret key", () => {
    expect(parseServerEnv({ SUPABASE_SECRET_KEY: "sb_secret_test" })).toEqual({
      SUPABASE_SERVICE_ROLE_KEY: "sb_secret_test",
    });
  });
});
