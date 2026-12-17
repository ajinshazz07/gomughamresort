import type { Metadata } from "next";
import { Suspense } from "react";
import { RoomTypeForm } from "@/features/rooms/components/admin/room-type-form";
import { requirePagePermission } from "@/features/auth/services/session";
import { listMedia } from "@/features/cms/services/media.service";
import { createRoomTypeAction } from "@/app/admin/(panel)/rooms/actions";

export const metadata: Metadata = { title: "New room type" };

async function Guarded() {
  await requirePagePermission("rooms.manage");
  const media = await listMedia();
  return (
    <RoomTypeForm
      isNew
      media={media}
      onSave={createRoomTypeAction}
      defaults={{ name: "", slug: "", description: "", maxAdults: 2, maxChildren: 0, maxOccupancy: 2, amenities: [], imageIds: [], sortOrder: 0, active: false }}
    />
  );
}

export default function NewRoomTypePage() {
  return (
    <div className="grid gap-4">
      <h2 className="text-lg font-semibold">New room type</h2>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <Guarded />
      </Suspense>
    </div>
  );
}
