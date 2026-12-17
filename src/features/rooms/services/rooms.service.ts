import "server-only";
import { createClient } from "@/server/supabase/server";
import { UserFacingError } from "@/shared/lib/action-error";
import { roomSchema, roomStatusSchema, type RoomInput, type RoomStatus } from "@/features/rooms/schemas/schemas";
import { requirePermission } from "@/features/auth/services/session";

export type AdminRoom = {
  id: string;
  roomTypeId: string;
  roomTypeName: string;
  roomNumber: string;
  floor: string;
  status: RoomStatus;
  notes: string;
};

export async function listRooms(): Promise<AdminRoom[]> {
  await requirePermission("rooms.view");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("rooms")
    .select("id, room_type_id, room_number, floor, status, notes, room_types(name)")
    .order("room_number");
  if (error) throw error;
  return data.map((r) => ({
    id: r.id, roomTypeId: r.room_type_id, roomTypeName: r.room_types?.name ?? "", roomNumber: r.room_number,
    floor: r.floor, status: r.status, notes: r.notes,
  }));
}

function numberTaken(error: { code?: string } | null) {
  return error?.code === "23505";
}

export async function createRoom(input: RoomInput): Promise<void> {
  await requirePermission("rooms.manage");
  const v = roomSchema.parse(input);
  const supabase = await createClient();
  const { error } = await supabase
    .from("rooms")
    .insert({ room_type_id: v.roomTypeId, room_number: v.roomNumber, floor: v.floor, notes: v.notes });
  if (numberTaken(error)) throw new UserFacingError("Room number already exists.");
  if (error) throw error;
}

export async function updateRoom(id: string, input: RoomInput): Promise<void> {
  await requirePermission("rooms.manage");
  const v = roomSchema.parse(input);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("rooms")
    .update({ room_type_id: v.roomTypeId, room_number: v.roomNumber, floor: v.floor, notes: v.notes })
    .eq("id", id)
    .select("id");
  if (numberTaken(error)) throw new UserFacingError("Room number already exists.");
  if (error) throw error;
  if (!data.length) throw new UserFacingError("That room no longer exists.");
}

/** Housekeeping status needs rooms.status; retiring a room (or bringing one back) needs rooms.manage. */
export async function setRoomStatus(id: string, status: RoomStatus): Promise<{ retiredChanged: boolean }> {
  const next = roomStatusSchema.parse(status);
  await requirePermission("rooms.status");
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase.from("rooms").select("status").eq("id", id).maybeSingle();
  if (readError) throw readError;
  if (!current) throw new UserFacingError("That room no longer exists.");
  const retiredChanged = (current.status === "retired") !== (next === "retired");
  if (retiredChanged) await requirePermission("rooms.manage");
  const { error } = await supabase.from("rooms").update({ status: next }).eq("id", id);
  if (error) throw error;
  return { retiredChanged };
}
