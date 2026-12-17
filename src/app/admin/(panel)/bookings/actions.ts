"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { StaffBookingInput } from "@/features/bookings/schemas/staff-schemas";
import { toActionError } from "@/shared/lib/action-error";
import type { ActionResult } from "@/features/auth/schemas/auth";
import { assignRooms, cancelBooking, checkIn, checkOut, confirmBooking, createStaffBooking } from "@/features/bookings/services/staff-bookings.service";

async function run(work: () => Promise<void>, message: string): Promise<ActionResult> {
  try {
    await work();
  } catch (e) {
    return toActionError(e);
  }
  // Availability is calculated per request (never cached), so refreshing this page is all that is needed.
  refresh();
  return { ok: true, message };
}

export async function confirmBookingAction(id: string, note: string): Promise<ActionResult> {
  return run(() => confirmBooking(id, note), "Booking confirmed.");
}

export async function cancelBookingAction(id: string, reason: string): Promise<ActionResult> {
  return run(() => cancelBooking(id, reason), "Booking cancelled.");
}

export async function assignRoomsAction(id: string, roomIds: string[]): Promise<ActionResult> {
  return run(() => assignRooms(id, roomIds), "Rooms assigned.");
}

export async function checkInAction(id: string): Promise<ActionResult> {
  return run(() => checkIn(id), "Checked in.");
}

export async function checkOutAction(id: string): Promise<ActionResult> {
  return run(() => checkOut(id), "Checked out.");
}

export async function createStaffBookingAction(input: StaffBookingInput): Promise<ActionResult> {
  let reference: string;
  try {
    ({ reference } = await createStaffBooking(input));
  } catch (e) {
    return toActionError(e);
  }
  redirect(`/admin/bookings/${reference}`);
}
