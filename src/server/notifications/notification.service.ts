import "server-only";
import { publicEnv } from "@/shared/lib/env";
import type { BookingView } from "@/features/bookings/services/bookings.service";
import { mailer } from "./mailer";
import { bookingEmail, type BookingEmailExtra, type BookingEmailKind } from "./templates";

/**
 * Emails the guest about a booking. Call it only after the database call has returned (the change is
 * committed). It never throws: a failed email must not undo or hide a booking.
 */
export async function sendBookingEmail(kind: BookingEmailKind, booking: BookingView, extra: BookingEmailExtra = {}): Promise<void> {
  if (!booking.guestEmail) return;
  try {
    const m = mailer();
    if (!m) {
      console.info(`booking email skipped (no SMTP_HOST): ${kind} ${booking.reference}`);
      return;
    }
    const msg = bookingEmail(kind, booking, publicEnv().NEXT_PUBLIC_SITE_URL, extra);
    await m.transport.sendMail({ from: m.from, to: booking.guestEmail, subject: msg.subject, text: msg.text, html: msg.html });
  } catch (e) {
    console.error(`booking email failed: ${kind} ${booking.reference}`, e instanceof Error ? e.message : e);
  }
}
