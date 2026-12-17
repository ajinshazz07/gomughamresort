import "server-only";
import { createClient } from "@/server/supabase/server";
import { UserFacingError } from "@/shared/lib/action-error";
import { roomTypeSchema, type RoomTypeInput } from "@/features/rooms/schemas/schemas";
import { requirePermission } from "@/features/auth/services/session";
import { logAdminAction } from "@/server/audit/audit.service";

export type AdminRoomType = {
  id: string;
  name: string;
  slug: string;
  description: string;
  maxAdults: number;
  maxChildren: number;
  maxOccupancy: number;
  amenities: string[];
  imageIds: string[];
  sortOrder: number;
  active: boolean;
  /** Physical rooms of this type that are not retired. */
  roomCount: number;
};

const SELECT = "id, name, slug, description, max_adults, max_children, max_occupancy, amenities, sort_order, active, room_type_images(media_id, sort_order), rooms(status)";

type Row = {
  id: string; name: string; slug: string; description: string; max_adults: number; max_children: number; max_occupancy: number;
  amenities: string[]; sort_order: number; active: boolean;
  room_type_images: { media_id: string; sort_order: number }[];
  rooms: { status: string }[];
};

function toAdmin(r: Row): AdminRoomType {
  return {
    id: r.id, name: r.name, slug: r.slug, description: r.description,
    maxAdults: r.max_adults, maxChildren: r.max_children, maxOccupancy: r.max_occupancy,
    amenities: r.amenities, sortOrder: r.sort_order, active: r.active,
    imageIds: [...r.room_type_images].sort((a, b) => a.sort_order - b.sort_order).map((i) => i.media_id),
    roomCount: r.rooms.filter((x) => x.status !== "retired").length,
  };
}

export async function listRoomTypes(): Promise<AdminRoomType[]> {
  await requirePermission("rooms.view");
  const supabase = await createClient();
  const { data, error } = await supabase.from("room_types").select(SELECT).order("sort_order").order("name");
  if (error) throw error;
  return (data as Row[]).map(toAdmin);
}

export async function getRoomType(id: string): Promise<AdminRoomType | null> {
  await requirePermission("rooms.view");
  const supabase = await createClient();
  const { data, error } = await supabase.from("room_types").select(SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? toAdmin(data as Row) : null;
}

function columns(v: RoomTypeInput) {
  return {
    name: v.name, slug: v.slug, description: v.description, max_adults: v.maxAdults, max_children: v.maxChildren,
    max_occupancy: v.maxOccupancy, amenities: v.amenities, sort_order: v.sortOrder, active: v.active,
  };
}

function duplicateSlug(error: { code?: string } | null) {
  return error?.code === "23505";
}

async function replaceImages(roomTypeId: string, imageIds: string[]) {
  const supabase = await createClient();
  const { error } = await supabase.from("room_type_images").delete().eq("room_type_id", roomTypeId);
  if (error) throw error;
  if (!imageIds.length) return;
  const { error: insertError } = await supabase
    .from("room_type_images")
    .insert([...new Set(imageIds)].map((media_id, sort_order) => ({ room_type_id: roomTypeId, media_id, sort_order })));
  if (insertError) throw insertError;
}

export async function createRoomType(input: RoomTypeInput): Promise<{ id: string }> {
  const user = await requirePermission("rooms.manage");
  const v = roomTypeSchema.parse(input);
  const supabase = await createClient();
  const { data, error } = await supabase.from("room_types").insert(columns(v)).select("id").single();
  if (duplicateSlug(error)) throw new UserFacingError("Another room type already uses that address.");
  if (error || !data) throw error ?? new Error("room type insert failed");
  await replaceImages(data.id, v.imageIds);
  await logAdminAction({ actorId: user.id, action: "room_type.created", entityType: "room_type", entityId: data.id, metadata: { name: v.name } });
  return { id: data.id };
}

export async function updateRoomType(id: string, input: RoomTypeInput): Promise<void> {
  const user = await requirePermission("rooms.manage");
  const v = roomTypeSchema.parse(input);
  const before = await getRoomType(id);
  if (!before) throw new UserFacingError("That room type no longer exists.");

  const supabase = await createClient();
  const { error } = await supabase.from("room_types").update(columns(v)).eq("id", id);
  if (duplicateSlug(error)) throw new UserFacingError("Another room type already uses that address.");
  if (error) throw error;
  if (JSON.stringify(before.imageIds) !== JSON.stringify(v.imageIds)) await replaceImages(id, v.imageIds);

  const fields = (Object.keys(v) as (keyof RoomTypeInput)[]).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(v[k]));
  if (fields.length) {
    await logAdminAction({ actorId: user.id, action: "room_type.updated", entityType: "room_type", entityId: id, metadata: { fields } });
  }
}
