import "server-only";
import { ForbiddenError } from "@/features/auth/services/session";

/** Errors a service throws on purpose, with a message safe to show to staff. */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingError";
  }
}

export function toActionError(e: unknown): { ok: false; error: string } {
  if (e instanceof ForbiddenError) return { ok: false, error: "You don't have permission to do that." };
  if (e instanceof UserFacingError) return { ok: false, error: e.message };
  console.error(e);
  return { ok: false, error: "Something went wrong. Please try again." };
}
