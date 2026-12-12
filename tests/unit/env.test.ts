import { describe, expect, it } from "vitest";
import { parsePublicEnv } from "@/lib/env";
import { parseServerEnv } from "@/lib/env.server";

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
});

describe("parseServerEnv", () => {
  it("never reads the service role key from a NEXT_PUBLIC_ name", () => {
    expect(() => parseServerEnv({ NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY: "x" })).toThrow();
  });

  it("reads SUPABASE_SERVICE_ROLE_KEY", () => {
    expect(parseServerEnv({ SUPABASE_SERVICE_ROLE_KEY: "svc" })).toEqual({
      SUPABASE_SERVICE_ROLE_KEY: "svc",
    });
  });
});
