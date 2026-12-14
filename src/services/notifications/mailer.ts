import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

/** SMTP settings (all optional: without SMTP_HOST, email is skipped and logged). Never NEXT_PUBLIC_. */
export function mailEnv() {
  return {
    host: process.env.SMTP_HOST?.trim() || null,
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER?.trim() || null,
    pass: process.env.SMTP_PASS || null,
    from: process.env.MAIL_FROM?.trim() || "Kovalam Resort <bookings@kovalamresort.example>",
  };
}

let transport: Transporter | null = null;

export function mailer(): { transport: Transporter; from: string } | null {
  const env = mailEnv();
  if (!env.host) return null;
  transport ??= nodemailer.createTransport({
    host: env.host,
    port: env.port,
    secure: env.port === 465,
    auth: env.user ? { user: env.user, pass: env.pass ?? "" } : undefined,
  });
  return { transport, from: env.from };
}
