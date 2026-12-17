import { describe, expect, it } from "vitest";
import { authErrorMessage } from "@/features/auth/services/auth-errors";

describe("authErrorMessage", () => {
  it("never says which of email or password was wrong", () => {
    expect(authErrorMessage("invalid_credentials")).toBe("Incorrect email or password.");
  });

  it("maps duplicate signups, unconfirmed email and rate limits", () => {
    expect(authErrorMessage("user_already_exists")).toBe("An account with this email already exists.");
    expect(authErrorMessage("email_exists")).toBe("An account with this email already exists.");
    expect(authErrorMessage("email_not_confirmed")).toBe("Please confirm your email address first, using the link we sent you.");
    expect(authErrorMessage("over_request_rate_limit")).toBe("Too many attempts. Please wait a few minutes and try again.");
    expect(authErrorMessage("weak_password")).toBe("Choose a stronger password.");
  });

  it("falls back to a generic message for unknown codes", () => {
    expect(authErrorMessage(undefined)).toBe("Something went wrong. Please try again.");
    expect(authErrorMessage("unexpected_failure")).toBe("Something went wrong. Please try again.");
  });
});
