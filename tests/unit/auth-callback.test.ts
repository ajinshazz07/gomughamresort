import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const SITE = "https://ajinsha.art";

const m = vi.hoisted(() => ({
  exchange: vi.fn<(code: string) => Promise<{ error: Error | null }>>(async () => ({ error: null })),
}));

vi.mock("@/shared/lib/env", () => ({ publicEnv: () => ({ NEXT_PUBLIC_SITE_URL: "https://ajinsha.art" }) }));
vi.mock("@/server/supabase/server", () => ({
  createClient: vi.fn(async () => ({ auth: { exchangeCodeForSession: m.exchange } })),
}));

const { GET } = await import("@/app/auth/callback/route");

// Behind Hostinger's proxy the request's own origin is the internal address, not the public site.
const callback = (query: string) => new NextRequest(`http://0.0.0.0:3000/auth/callback${query}`);

beforeEach(() => {
  m.exchange.mockReset().mockResolvedValue({ error: null });
});

describe("/auth/callback redirects to the public site, not the request's own address", () => {
  it("sends a valid reset link on to the next page", async () => {
    const res = await GET(callback("?code=abc&next=/reset-password"));
    expect(m.exchange).toHaveBeenCalledWith("abc");
    expect(res.headers.get("location")).toBe(`${SITE}/reset-password`);
  });

  it("defaults to /my-bookings when no next is given", async () => {
    const res = await GET(callback("?code=abc"));
    expect(res.headers.get("location")).toBe(`${SITE}/my-bookings`);
  });

  it("sends a missing code to the login page with an error", async () => {
    const res = await GET(callback(""));
    expect(m.exchange).not.toHaveBeenCalled();
    expect(res.headers.get("location")).toBe(`${SITE}/login?error=link`);
  });

  it("sends a rejected code to the login page with an error", async () => {
    m.exchange.mockResolvedValue({ error: new Error("expired") });
    const res = await GET(callback("?code=bad&next=/reset-password"));
    expect(res.headers.get("location")).toBe(`${SITE}/login?error=link`);
  });

  it("ignores a next that points at another site", async () => {
    const res = await GET(callback("?code=abc&next=//evil.example"));
    expect(res.headers.get("location")).toBe(`${SITE}/my-bookings`);
  });
});
