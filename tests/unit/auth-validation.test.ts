import { describe, expect, it } from "vitest";
import { forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from "@/features/auth/schemas/auth";

const valid = { fullName: "Asha", email: "a@b.co", password: "longenough1", confirmPassword: "longenough1" };

describe("registerSchema", () => {
  it("rejects a short password", () => {
    expect(registerSchema.safeParse({ ...valid, password: "short", confirmPassword: "short" }).success).toBe(false);
  });

  it("puts a mismatch error on confirmPassword", () => {
    const r = registerSchema.safeParse({ ...valid, confirmPassword: "different1" });
    expect(r.success).toBe(false);
    expect(r.error!.flatten().fieldErrors.confirmPassword).toBeDefined();
  });

  it("rejects a password over 72 characters (bcrypt limit)", () => {
    const long = "a".repeat(73);
    expect(registerSchema.safeParse({ ...valid, password: long, confirmPassword: long }).success).toBe(false);
  });

  it("rejects a one-letter name and an invalid phone", () => {
    expect(registerSchema.safeParse({ ...valid, fullName: "A" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, phone: "call me" }).success).toBe(false);
  });

  it("accepts a valid registration, with or without phone", () => {
    expect(registerSchema.safeParse(valid).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, phone: "+91 98470 12345" }).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, phone: "" }).success).toBe(true);
  });

  it("trims and lowercases the email", () => {
    const r = registerSchema.parse({ ...valid, email: "  Asha@Example.COM " });
    expect(r.email).toBe("asha@example.com");
  });
});

describe("loginSchema", () => {
  it("rejects an invalid email and an empty password", () => {
    expect(loginSchema.safeParse({ email: "not-an-email", password: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
  });
});

describe("password reset schemas", () => {
  it("validates forgot-password email", () => {
    expect(forgotPasswordSchema.safeParse({ email: "a@b.co" }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: "nope" }).success).toBe(false);
  });

  it("requires matching new passwords", () => {
    expect(resetPasswordSchema.safeParse({ password: "longenough1", confirmPassword: "longenough2" }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ password: "longenough1", confirmPassword: "longenough1" }).success).toBe(true);
  });
});
