import { beforeEach, describe, expect, it, vi } from "vitest";

const { under, headerValues } = vi.hoisted(() => ({ under: vi.fn(), headerValues: { current: new Headers() } }));
vi.mock("@/server/security/rate-limit", async (original) => ({ ...(await original<object>()), underRateLimit: under }));
vi.mock("next/headers", () => ({ headers: async () => headerValues.current }));

import { networkOf, resetAllowed, signInAllowed, signUpAllowed } from "@/features/auth/services/attempt-limit";

describe("networkOf", () => {
  it("keeps an IPv4 address and groups IPv6 by its network, however it is written", () => {
    expect(networkOf("203.0.113.9")).toBe("203.0.113.9");
    expect(networkOf("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe("2001:db8:1:2");
    expect(networkOf("2001:0db8:1:2::1")).toBe("2001:db8:1:2");
    expect(networkOf("2001:db8::1")).toBe("2001:db8:0:0");
    expect(networkOf("::ffff:203.0.113.9")).toBe("203.0.113.9");
    expect(networkOf("unknown")).toBe("unknown");
  });
});

describe("attempt limits", () => {
  beforeEach(() => { under.mockReset().mockResolvedValue(true); headerValues.current = new Headers({ "x-real-ip": "203.0.113.9" }); });

  it("limits one account from one network, and the network as a whole", async () => {
    expect(await signInAllowed("Owner@Example.com ")).toBe(true);
    expect(under.mock.calls.map(([, max, seconds]) => [max, seconds])).toEqual([[30, 900], [8, 900]]);
    expect(under.mock.calls[1][0]).toContain("203.0.113.9");
  });
  it("never stores the email address, and treats spellings of it as one", async () => {
    await signInAllowed("Owner@Example.com ");
    await signInAllowed("owner@example.com");
    const keys = under.mock.calls.map(([k]) => k as string);
    expect(keys.join()).not.toMatch(/owner|example/i);
    expect(keys[1]).toBe(keys[3]);
    expect(Math.max(...keys.map((k) => k.length))).toBeLessThanOrEqual(120);
  });
  it("says no when either limit is reached", async () => {
    under.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await signInAllowed("a@b.test")).toBe(false);
    under.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    expect(await signInAllowed("a@b.test")).toBe(false);
  });
  it("limits new accounts and reset emails", async () => {
    under.mockResolvedValue(false);
    expect(await signUpAllowed()).toBe(false);
    expect(await resetAllowed("a@b.test")).toBe(false);
  });
});
