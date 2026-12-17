import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RoomTypeForm } from "@/features/rooms/components/admin/room-type-form";
import { requirePagePermission } from "@/features/auth/services/session";
import { listMedia } from "@/features/cms/services/media.service";
import { getRoomType } from "@/features/rooms/services/room-types.service";
import { updateRoomTypeAction } from "@/app/admin/(panel)/rooms/actions";

export const metadata: Metadata = { title: "Edit room type" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Editor({ params }: { params: PageProps<"/admin/rooms/types/[id]">["params"] }) {
  await requirePagePermission("rooms.manage");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [roomType, media] = await Promise.all([getRoomType(id), listMedia()]);
  if (!roomType) notFound();
  const defaults = {
    name: roomType.name, slug: roomType.slug, description: roomType.description, maxAdults: roomType.maxAdults,
    maxChildren: roomType.maxChildren, maxOccupancy: roomType.maxOccupancy, amenities: roomType.amenities,
    imageIds: roomType.imageIds, sortOrder: roomType.sortOrder, active: roomType.active,
  };
  return (
    <div className="grid gap-4">
      <h2 className="text-lg font-semibold">{roomType.name}</h2>
      <RoomTypeForm isNew={false} media={media} defaults={defaults} onSave={updateRoomTypeAction.bind(null, id)} />
    </div>
  );
}

export default function EditRoomTypePage(props: PageProps<"/admin/rooms/types/[id]">) {
  return (
    <div className="grid gap-4">
      <Link href="/admin/rooms" className="text-sm text-muted-foreground hover:underline">← All rooms</Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <Editor params={props.params} />
      </Suspense>
    </div>
  );
}
