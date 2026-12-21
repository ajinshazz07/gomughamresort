import "server-only";
import { UserFacingError } from "@/shared/lib/action-error";
import { bookingErrorFor } from "@/features/bookings/lib/errors";
import { guestDetailsSchema, holdRequestSchema, type GuestDetails, type HoldRequest } from "@/features/bookings/schemas/schemas";
import { BOOKING_STATUS_LABELS, guestCanCancel, type BookingStatus } from "@/features/bookings/lib/status";
import type { MealPlan } from "@/features/rooms/lib/meal-plans";
import type { Db } from "@/server/supabase/request";
import { sendBookingEmail } from "@/server/notifications/notification.service";

/** An error from a booking function, with the HTTP status the API should answer with. */
export class BookingError extends UserFacingError {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "BookingError";
  }
}

export function throwBookingError(error: { code?: string; message: string }): never {
  const mapped = bookingErrorFor(error);
  if (mapped) throw new BookingError(mapped.message, mapped.status);
  throw new Error(`booking call failed: ${error.message}`);
}

export type BookingView = {
  id: string;
  reference: string;
  status: BookingStatus;
  statusLabel: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  rooms: number;
  roomTypeId: string;
  roomTypeName: string;
  ratePlanName: string;
  mealPlan: MealPlan;
  cancellationPolicy: string;
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
  currency: "INR";
  guestName: string | null;
  guestEmail: string | null;
  guestPhone: string | null;
  specialRequests: string;
  holdExpiresAt: string | null;
  /** Still held right now: status hold, hold not released and not past its expiry (the expiry job may not have run yet). */
  holdOpen: boolean;
  canCancel: boolean;
  createdAt: string;
};

export const BOOKING_COLUMNS =
  "id, reference, status, check_in, check_out, adults, children, rooms_count, room_type_id, room_type_name, rate_plan_name, meal_plan, cancellation_policy, subtotal_minor, tax_minor, total_minor, guest_name, guest_email, guest_phone, special_requests, created_at, inventory_holds(expires_at, released_at)";

export type BookingRow = {
  id: string; reference: string; status: BookingStatus; check_in: string; check_out: string; adults: number; children: number;
  rooms_count: number; room_type_id: string; room_type_name: string; rate_plan_name: string; meal_plan: MealPlan; cancellation_policy: string;
  subtotal_minor: number; tax_minor: number; total_minor: number; guest_name: string | null; guest_email: string | null;
  guest_phone: string | null; special_requests: string; created_at: string;
  inventory_holds: { expires_at: string; released_at: string | null } | null;
};

const DAY_MS = 86_400_000;

export function toBookingView(r: BookingRow): BookingView {
  const hold = r.inventory_holds;
  const open = hold && !hold.released_at && (r.status === "hold" || r.status === "pending_payment");
  return {
    id: r.id,
    reference: r.reference,
    status: r.status,
    statusLabel: BOOKING_STATUS_LABELS[r.status],
    checkIn: r.check_in,
    checkOut: r.check_out,
    nights: Math.round((Date.parse(`${r.check_out}T00:00:00Z`) - Date.parse(`${r.check_in}T00:00:00Z`)) / DAY_MS),
    adults: r.adults,
    children: r.children,
    rooms: r.rooms_count,
    roomTypeId: r.room_type_id,
    roomTypeName: r.room_type_name,
    ratePlanName: r.rate_plan_name,
    mealPlan: r.meal_plan,
    cancellationPolicy: r.cancellation_policy,
    subtotalMinor: Number(r.subtotal_minor),
    taxMinor: Number(r.tax_minor),
    totalMinor: Number(r.total_minor),
    currency: "INR",
    guestName: r.guest_name,
    guestEmail: r.guest_email,
    guestPhone: r.guest_phone,
    specialRequests: r.special_requests,
    holdExpiresAt: open ? hold.expires_at : null,
    holdOpen: Boolean(open && r.status === "hold" && Date.parse(hold.expires_at) > Date.now()),
    canCancel: guestCanCancel(r.status),
    createdAt: r.created_at,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REFERENCE = /^KR-[A-Z0-9]{6}$/;

/**
 * A booking the caller may see (RLS: own, or staff with bookings.view), by id or reference; null otherwise.
 * `ownerId` narrows it to that customer's own bookings (guest pages: staff see their own only, like anyone).
 */
export async function getBooking(db: Db, idOrReference: string, opts: { ownerId?: string } = {}): Promise<BookingView | null> {
  const key = idOrReference.trim();
  let query = db.from("bookings").select(BOOKING_COLUMNS);
  if (opts.ownerId) query = query.eq("customer_id", opts.ownerId);
  if (UUID.test(key)) query = query.eq("id", key);
  else if (REFERENCE.test(key.toUpperCase())) query = query.eq("reference", key.toUpperCase());
  else return null;
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data ? toBookingView(data as unknown as BookingRow) : null;
}

/** The signed-in customer's own bookings, newest first. */
export async function listOwnBookings(db: Db, userId: string): Promise<BookingView[]> {
  const { data, error } = await db.from("bookings").select(BOOKING_COLUMNS).eq("customer_id", userId).order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  return (data as unknown as BookingRow[]).map(toBookingView);
}

async function mustGet(db: Db, id: string): Promise<BookingView> {
  const b = await getBooking(db, id);
  if (!b) throw new BookingError("Booking not found.", 404);
  return b;
}

/** Holds rooms for the caller. Prices come from the database; anything else in the input is ignored. */
export async function holdBooking(db: Db, input: HoldRequest): Promise<BookingView> {
  const v = holdRequestSchema.parse(input);
  const { data, error } = await db.rpc("create_booking_hold", {
    p_rate_plan_id: v.ratePlanId, p_check_in: v.checkIn, p_check_out: v.checkOut, p_adults: v.adults, p_children: v.children, p_rooms: v.rooms,
  });
  if (error) throwBookingError(error);
  const held = data?.[0];
  if (!held) throw new Error("hold returned no booking");
  return mustGet(db, held.booking_id);
}

export async function completeBooking(db: Db, input: GuestDetails): Promise<BookingView> {
  const v = guestDetailsSchema.parse(input);
  const { error } = await db.rpc("complete_booking", {
    p_booking_id: v.bookingId, p_guest_name: v.guestName, p_guest_email: v.guestEmail, p_guest_phone: v.guestPhone, p_special_requests: v.specialRequests,
  });
  if (error) throwBookingError(error);
  const booking = await mustGet(db, v.bookingId);
  await sendBookingEmail("received", booking);
  return booking;
}

/** A plan a held booking could switch to, with what the whole stay would cost on it (all rooms, GST included in `totalMinor`). */
export type PlanQuote = { ratePlanId: string; ratePlanName: string; mealPlan: MealPlan; subtotalMinor: number; taxMinor: number; totalMinor: number };

/**
 * The rate plans of a held booking's room type, priced for its dates (the database does the pricing). Empty when the
 * booking is not the caller's or the quote function is not installed yet, so the page then simply offers no breakfast option.
 */
export async function quoteHoldPlans(db: Db, bookingId: string): Promise<PlanQuote[]> {
  const { data, error } = await db.rpc("quote_hold_rate_plans", { p_booking_id: bookingId });
  if (error) {
    if (error.code === "PGRST202" || error.code === "42501") return [];
    throwBookingError(error);
  }
  return (data ?? []).map((r) => ({
    ratePlanId: r.rate_plan_id, ratePlanName: r.rate_plan_name, mealPlan: r.meal_plan,
    subtotalMinor: Number(r.subtotal_minor), taxMinor: Number(r.tax_minor), totalMinor: Number(r.total_minor),
  }));
}

/** Switches a held booking between Room only and Bed and breakfast. The reference, rooms and hold timer stay the same. */
export async function changeHoldMealPlan(db: Db, bookingId: string, mealPlan: "room_only" | "breakfast"): Promise<BookingView> {
  const target = (await quoteHoldPlans(db, bookingId)).find((q) => q.mealPlan === mealPlan);
  if (!target) throw new BookingError("That option isn't available for these dates.", 400);
  const { error } = await db.rpc("change_hold_rate_plan", { p_booking_id: bookingId, p_rate_plan_id: target.ratePlanId });
  if (error) throwBookingError(error);
  return mustGet(db, bookingId);
}

export async function cancelOwnBooking(db: Db, id: string, reason: string): Promise<BookingView> {
  const { error } = await db.rpc("cancel_booking", { p_booking_id: id, p_reason: reason.slice(0, 500) });
  if (error) throwBookingError(error);
  const booking = await mustGet(db, id);
  await sendBookingEmail("cancelled", booking);
  return booking;
}
