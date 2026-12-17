"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { toActionError } from "@/shared/lib/action-error";
import type { RoomInput, RoomStatus, RoomTypeInput } from "@/features/rooms/schemas/schemas";
import type { ActionResult } from "@/features/auth/schemas/auth";
import { createRoom, setRoomStatus, updateRoom } from "@/features/rooms/services/rooms.service";
import { createRoomType, updateRoomType } from "@/features/rooms/services/room-types.service";

const SLUG_TAKEN = "Another room type already uses that address.";
const NUMBER_TAKEN = "Room number already exists.";

// Room types are public (cache tag 'rooms'). Physical rooms are not, except that retiring one
// changes the default number of sellable rooms.

export async function createRoomTypeAction(values: RoomTypeInput): Promise<ActionResult> {
  try {
    await createRoomType(values);
  } catch (e) {
    const result = toActionError(e);
    return result.error === SLUG_TAKEN ? { ...result, fieldErrors: { slug: [SLUG_TAKEN] } } : result;
  }
  updateTag("rooms");
  redirect("/admin/rooms");
}

export async function updateRoomTypeAction(id: string, values: RoomTypeInput): Promise<ActionResult> {
  try {
    await updateRoomType(id, values);
    updateTag("rooms");
    return { ok: true, message: "Saved." };
  } catch (e) {
    const result = toActionError(e);
    return result.error === SLUG_TAKEN ? { ...result, fieldErrors: { slug: [SLUG_TAKEN] } } : result;
  }
}

export async function createRoomAction(values: RoomInput): Promise<ActionResult> {
  try {
    await createRoom(values);
    refresh();
    return { ok: true, message: `Room ${values.roomNumber.trim()} added.` };
  } catch (e) {
    const result = toActionError(e);
    return result.error === NUMBER_TAKEN ? { ...result, fieldErrors: { roomNumber: [NUMBER_TAKEN] } } : result;
  }
}

export async function updateRoomAction(id: string, values: RoomInput): Promise<ActionResult> {
  try {
    await updateRoom(id, values);
    refresh();
    return { ok: true, message: "Saved." };
  } catch (e) {
    const result = toActionError(e);
    return result.error === NUMBER_TAKEN ? { ...result, fieldErrors: { roomNumber: [NUMBER_TAKEN] } } : result;
  }
}

export async function setRoomStatusAction(id: string, status: RoomStatus): Promise<ActionResult> {
  try {
    const { retiredChanged } = await setRoomStatus(id, status);
    if (retiredChanged) updateTag("rooms");
    else refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    return toActionError(e);
  }
}
