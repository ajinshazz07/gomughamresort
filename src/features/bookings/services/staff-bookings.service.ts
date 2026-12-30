import "server-only";
import { BOOKING_STATUSES, type BookingStatus } from "@/features/bookings/lib/status";
import { cancelReasonSchema, roomIdsSchema, staffBookingSchema, staffNoteSchema, type StaffBookingInput } from "@/features/bookings/schemas/staff-schemas";
import { UserFacingError } from "@/shared/lib/action-error";
import { createAdminClient } from "@/server/supabase/admin";
import { createClient } from "@/server/supabase/server";
import type { Db } from "@/server/supabase/request";
import { requirePermission } from "@/features/auth/services/session";
import { logAdminAction } from "@/server/audit/audit.service";
import { sendBookingEmail } from "@/server/notifications/notification.service";
import { BOOKING_COLUMNS, getBooking, throwBookingError, toBookingView, type BookingRow, type BookingView } from "./bookings.service";

export const BOOKINGS_PER_PAGE = 25;

export type BookingFilters = { status?: string; from?: string; to?: string; q?: string; page?: number };

/** What staff see beside every booking: where it came from, and (for OTA bookings) the reservation and who collects. */
export type StaffListItem = BookingView & {
  source: string;
  overbooked: boolean;
  /** The OTA's reservation id; null for bookings made here. */
  otaReservationId: string | null;
  otaPaymentModel: "ota_collect" | "pay_at_property" | null;
};

export type StaffBookingView = StaffListItem & {
  customerId: string | null;
  staffNote: string;
  cancelReason: string | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  assignedRooms: { id: string; roomNumber: string }[];
  availableRooms: { id: string; roomNumber: string }[];
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;

const OTA_COLUMNS = "overbooked, external_reservation_id, ota_payment_model, booking_sources(name)";
type OtaRow = { overbooked: boolean; external_reservation_id: string | null; ota_payment_model: string | null; booking_sources: { name: string } | null };

function otaFields(row: OtaRow): Pick<StaffListItem, "source" | "overbooked" | "otaReservationId" | "otaPaymentModel"> {
  return {
    source: row.booking_sources?.name ?? "",
    overbooked: row.overbooked,
    otaReservationId: row.external_reservation_id,
    otaPaymentModel: row.ota_payment_model === "ota_collect" || row.ota_payment_model === "pay_at_property" ? row.ota_payment_model : null,
  };
}

/** A search term for PostgREST `or(... ilike ...)`: wildcards escaped, and no characters that would end the filter. */
function likeTerm(q: string): string {
  return q.replace(/[,()"*:]/g, " ").replace(/[\\%_]/g, (c) => `\\${c}`).trim();
}

async function db(): Promise<Db> {
  return (await createClient()) as unknown as Db;
}

/** All bookings (bookings.view), arrivals soonest first, 25 a page. Search matches reference, guest name, email or phone. */
export async function listBookings(f: BookingFilters): Promise<{ bookings: StaffListItem[]; total: number }> {
  await requirePermission("bookings.view");
  const page = Math.max(1, Math.floor(f.page ?? 1) || 1);
  let query = (await db()).from("bookings").select(`${BOOKING_COLUMNS}, ${OTA_COLUMNS}`, { count: "exact" });
  if (f.status && (BOOKING_STATUSES as string[]).includes(f.status)) query = query.eq("status", f.status as BookingStatus);
  if (f.from && ISO.test(f.from)) query = query.gte("check_in", f.from);
  if (f.to && ISO.test(f.to)) query = query.lte("check_in", f.to);
  const term = likeTerm((f.q ?? "").slice(0, 100));
  if (term) {
    const p = `%${term}%`;
    query = query.or(`reference.ilike.${p},guest_name.ilike.${p},guest_email.ilike.${p},guest_phone.ilike.${p}`);
  }
  const { data, error, count } = await query
    .order("check_in")
    .order("created_at")
    .range((page - 1) * BOOKINGS_PER_PAGE, page * BOOKINGS_PER_PAGE - 1);
  if (error) throw error;
  return { bookings: (data as unknown as (BookingRow & OtaRow)[]).map((r) => ({ ...toBookingView(r), ...otaFields(r) })), total: count ?? 0 };
}

/** One customer's bookings for the guest page in the admin panel. */
export async function listGuestBookings(customerId: string): Promise<BookingView[]> {
  await requirePermission("bookings.view");
  const { data, error } = await (await db()).from("bookings").select(BOOKING_COLUMNS).eq("customer_id", customerId).order("check_in", { ascending: false }).limit(50);
  if (error) throw error;
  return (data as unknown as BookingRow[]).map(toBookingView);
}

type ExtraRow = OtaRow & {
  customer_id: string | null; confirmed_at: string | null; cancelled_at: string | null;
  checked_in_at: string | null; checked_out_at: string | null;
  booking_rooms: { room_id: string; rooms: { room_number: string } | null }[];
};

export async function getStaffBooking(reference: string): Promise<StaffBookingView | null> {
  await requirePermission("bookings.view");
  const ref = reference.trim().toUpperCase();
  if (!/^KR-[A-Z0-9]{6}$/.test(ref)) return null;
  const client = await db();
  const { data, error } = await client
    .from("bookings")
    .select(`${BOOKING_COLUMNS}, customer_id, confirmed_at, cancelled_at, checked_in_at, checked_out_at, ${OTA_COLUMNS}, booking_rooms(room_id, rooms(room_number))`)
    .eq("reference", ref)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as unknown as BookingRow & ExtraRow;
  const view = toBookingView(row);
  // Guests can read their own booking row, so signed-in accounts have no access to these two columns.
  const { data: internal, error: internalError } = await createAdminClient().from("bookings").select("staff_note, cancel_reason").eq("id", view.id).single();
  if (internalError) throw internalError;

  const assignedRooms = row.booking_rooms
    .map((r) => ({ id: r.room_id, roomNumber: r.rooms?.room_number ?? "?" }))
    .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true }));

  // Rooms of this type that no other live booking holds on any of these nights.
  const [{ data: rooms, error: roomsError }, { data: taken, error: takenError }] = await Promise.all([
    client.from("rooms").select("id, room_number").eq("room_type_id", view.roomTypeId).neq("status", "retired").order("room_number"),
    client
      .from("booking_rooms")
      .select("room_id, bookings!inner(id, status, check_in, check_out)")
      .in("bookings.status", ["confirmed", "checked_in"])
      .lt("bookings.check_in", view.checkOut)
      .gt("bookings.check_out", view.checkIn)
      .neq("bookings.id", view.id),
  ]);
  if (roomsError) throw roomsError;
  if (takenError) throw takenError;
  const takenIds = new Set((taken ?? []).map((t) => t.room_id));
  const availableRooms = (rooms ?? [])
    .filter((r) => !takenIds.has(r.id))
    .map((r) => ({ id: r.id, roomNumber: r.room_number }))
    .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true }));

  return {
    ...view,
    ...otaFields(row),
    customerId: row.customer_id,
    staffNote: internal.staff_note,
    cancelReason: internal.cancel_reason,
    confirmedAt: row.confirmed_at,
    cancelledAt: row.cancelled_at,
    checkedInAt: row.checked_in_at,
    checkedOutAt: row.checked_out_at,
    assignedRooms,
    availableRooms,
  };
}

type Change = {
  permission: "bookings.update" | "bookings.cancel";
  action: string;
  to: BookingStatus | null; // null: the status does not change (room assignment)
  call: (client: Db, id: string) => PromiseLike<{ error: { code?: string; message: string } | null }>;
  email?: "confirmed" | "cancelled";
};

/** Runs one booking function as the signed-in staff member, then audits it ({reference, from, to}) and emails the guest. */
async function change(id: string, c: Change): Promise<void> {
  const user = await requirePermission(c.permission);
  const client = await db();
  const before = await getBooking(client, id);
  if (!before) throw new UserFacingError("Booking not found.");
  const { error } = await c.call(client, before.id);
  if (error) throwBookingError(error);
  await logAdminAction({
    actorId: user.id,
    action: c.action,
    entityType: "booking",
    entityId: before.id,
    metadata: { reference: before.reference, from: before.status, to: c.to ?? before.status },
  });
  if (c.email) {
    const after = await getBooking(client, before.id);
    if (after) await sendBookingEmail(c.email, after);
  }
}

export function confirmBooking(id: string, note: string): Promise<void> {
  const n = staffNoteSchema.parse(note);
  return change(id, {
    permission: "bookings.update", action: "booking.confirmed", to: "confirmed", email: "confirmed",
    call: (c, bid) => c.rpc("confirm_booking", { p_booking_id: bid, p_note: n }),
  });
}

export async function cancelBooking(id: string, reason: string): Promise<void> {
  await requirePermission("bookings.cancel");
  const parsed = cancelReasonSchema.safeParse(reason);
  if (!parsed.success) throw new UserFacingError(parsed.error.issues[0].message);
  // An OTA booking belongs to the channel manager: cancelling it here would free the rooms while the OTA still
  // shows the guest as booked, so it has to be cancelled on the OTA, which then tells us.
  const { data: ota, error } = await (await db()).from("bookings").select("ota_connection_id, booking_sources(name)").eq("id", id).maybeSingle();
  if (error) throw error;
  if (ota?.ota_connection_id) {
    const name = (ota as unknown as { booking_sources: { name: string } | null }).booking_sources?.name ?? "the OTA";
    throw new UserFacingError(`Cancel this on ${name}: OTA bookings are changed by the channel manager.`);
  }
  return change(id, {
    permission: "bookings.cancel", action: "booking.cancelled", to: "cancelled", email: "cancelled",
    call: (c, bid) => c.rpc("cancel_booking", { p_booking_id: bid, p_reason: parsed.data }),
  });
}

export function assignRooms(id: string, roomIds: string[]): Promise<void> {
  const parsed = roomIdsSchema.safeParse(roomIds);
  if (!parsed.success) throw new UserFacingError(parsed.error.issues[0].message);
  return change(id, {
    permission: "bookings.update", action: "booking.rooms_assigned", to: null,
    call: (c, bid) => c.rpc("assign_booking_rooms", { p_booking_id: bid, p_room_ids: parsed.data }),
  });
}

export function checkIn(id: string): Promise<void> {
  return change(id, {
    permission: "bookings.update", action: "booking.checked_in", to: "checked_in",
    call: (c, bid) => c.rpc("check_in_booking", { p_booking_id: bid }),
  });
}

export function checkOut(id: string): Promise<void> {
  return change(id, {
    permission: "bookings.update", action: "booking.checked_out", to: "checked_out",
    call: (c, bid) => c.rpc("check_out_booking", { p_booking_id: bid }),
  });
}

/** A walk-in or phone booking, confirmed at once (bookings.create). Priced and checked for rooms in the database. */
export async function createStaffBooking(input: StaffBookingInput): Promise<{ reference: string }> {
  const user = await requirePermission("bookings.create");
  const v = staffBookingSchema.parse(input);
  const client = await db();
  const { data, error } = await client.rpc("staff_create_booking", {
    p_rate_plan_id: v.ratePlanId, p_check_in: v.checkIn, p_check_out: v.checkOut,
    p_adults: v.adults, p_children: v.children, p_rooms: v.rooms, p_source_code: v.source,
    p_guest_name: v.guestName, p_guest_email: v.guestEmail, p_guest_phone: v.guestPhone, p_special_requests: v.specialRequests, // "" email is stored as none
  });
  if (error) throwBookingError(error);
  const created = data?.[0];
  if (!created) throw new Error("staff_create_booking returned no booking");
  await logAdminAction({
    actorId: user.id, action: "booking.created", entityType: "booking", entityId: created.booking_id,
    metadata: { reference: created.reference, from: null, to: "confirmed" },
  });
  if (v.guestEmail) {
    const booking = await getBooking(client, created.booking_id);
    if (booking) await sendBookingEmail("confirmed", booking);
  }
  return { reference: created.reference };
}
