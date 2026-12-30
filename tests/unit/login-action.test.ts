import { beforeEach, describe, expect, it, vi } from "vitest";

const signIn = vi.fn();
vi.mock("@/server/supabase/server", () => ({ createClient: async () => ({ auth: { signInWithPassword: signIn } }) }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));

const allowed = vi.fn();
vi.mock("@/features/auth/services/attempt-limit", () => ({ signInAllowed: allowed, TOO_MANY_ATTEMPTS: "Too many attempts." }));

const { loginAction } = await import("@/app/(customer-auth)/login/actions");
const creds = { email: "guest@example.com", password: "correct-horse-1" };

async function redirectedTo(next: string | null): Promise<string> {
  try {
    await loginAction(creds, next);
  } catch (e) {
    return (e as Error).message.replace("REDIRECT:", "");
  }
  throw new Error("no redirect");
}

describe("loginAction redirect", () => {
  beforeEach(() => {
    signIn.mockReset().mockResolvedValue({ error: null });
    allowed.mockReset().mockResolvedValue(true);
  });

  it("does not even try the password once there were too many attempts", async () => {
    allowed.mockResolvedValue(false);
    expect(await loginAction(creds, null)).toEqual({ ok: false, error: "Too many attempts." });
    expect(signIn).not.toHaveBeenCalled();
  });

  it("sends a guest to the home page when there is no next", async () => {
    expect(await redirectedTo(null)).toBe("/");
  });
  it("returns to the page they were sent from", async () => {
    expect(await redirectedTo("/book?checkIn=2027-01-05")).toBe("/book?checkIn=2027-01-05");
  });
  it("ignores an off-site next and goes home", async () => {
    expect(await redirectedTo("https://evil.example")).toBe("/");
  });
});
