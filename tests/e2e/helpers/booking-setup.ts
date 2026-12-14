import type { APIRequestContext } from "@playwright/test";
import { completeViaApi, createTestCustomerSession, holdViaApi } from "./bookings";
import { resortDate, shortId } from "./rooms";

/** A booking waiting for payment, made by a new customer through the public API. */
export async function createPendingBooking(request: APIRequestContext, ratePlanId: string, from = 4, nights = 2) {
  const guest = await createTestCustomerSession();
  const guestEmail = `guest+${shortId()}@example.test`;
  const body = { ratePlanId, checkIn: resortDate(from), checkOut: resortDate(from + nights), adults: 2, children: 0, rooms: 1 };
  const held = await holdViaApi(request, guest.accessToken, body, `192.0.2.${Math.floor(Math.random() * 250)}`);
  if (held.status() !== 201) throw new Error(`hold failed: ${held.status()} ${await held.text()}`);
  const { booking } = await held.json();
  const done = await completeViaApi(request, guest.accessToken, {
    bookingId: booking.id, guestName: "Rema Nair", guestEmail, guestPhone: "+91 98470 44444", specialRequests: "",
  });
  if (done.status() !== 200) throw new Error(`complete failed: ${done.status()} ${await done.text()}`);
  return { id: booking.id as string, reference: booking.reference as string, guestEmail, customerId: guest.userId, checkIn: body.checkIn, checkOut: body.checkOut };
}
