const MESSAGES: Record<string, string> = {
  invalid_credentials: "Incorrect email or password.",
  user_already_exists: "An account with this email already exists.",
  email_exists: "An account with this email already exists.",
  email_not_confirmed: "Please confirm your email address first, using the link we sent you.",
  over_request_rate_limit: "Too many attempts. Please wait a few minutes and try again.",
  over_email_send_rate_limit: "Too many attempts. Please wait a few minutes and try again.",
  weak_password: "Choose a stronger password.",
};

/** User-facing text for a Supabase Auth error code. */
export function authErrorMessage(code: string | undefined): string {
  return (code && MESSAGES[code]) || "Something went wrong. Please try again.";
}
