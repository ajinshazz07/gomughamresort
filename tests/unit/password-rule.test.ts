import { describe, expect, it } from "vitest";
import { loginSchema, resetPasswordSchema } from "@/features/auth/schemas/auth";

const reset = (password: string) => resetPasswordSchema.safeParse({ password, confirmPassword: password });

describe("new passwords", () => {
  it.each(["short-1", "ninechars", "aaaaaaaaaaaa", "password123", "Password@2026", "1234567890", "qwertyuiop12", "admin@1234567"])("refuses %s", (p) => expect(reset(p).success).toBe(false));
  it.each(["Kovalam-new-2", "three quiet boats", "x9$Lm2pQr7"])("accepts %s", (p) => expect(reset(p).success).toBe(true));
  it("still lets people sign in with an older, shorter password", () => {
    expect(loginSchema.safeParse({ email: "a@b.test", password: "old-pw-1" }).success).toBe(true);
  });
});
