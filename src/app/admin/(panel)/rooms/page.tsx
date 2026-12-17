import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/shared/ui/button";
import { RoomTypeCards } from "@/features/rooms/components/admin/room-type-cards";
import { RoomsTable } from "@/features/rooms/components/admin/rooms-table";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { requirePagePermission } from "@/features/auth/services/session";
import { listRooms } from "@/features/rooms/services/rooms.service";
import { listRoomTypes } from "@/features/rooms/services/room-types.service";

export const metadata: Metadata = { title: "Rooms" };

async function Rooms() {
  const user = await requirePagePermission("rooms.view");
  const canManage = hasPermission(user.permissions, "rooms.manage");
  const canStatus = hasPermission(user.permissions, "rooms.status");
  const [roomTypes, rooms] = await Promise.all([listRoomTypes(), listRooms()]);
  return (
    <div className="grid min-w-0 gap-8">
      <section className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Room types</h2>
          {canManage ? <Link href="/admin/rooms/types/new" className={buttonVariants({ size: "sm" })}>New room type</Link> : null}
        </div>
        <RoomTypeCards roomTypes={roomTypes} canManage={canManage} />
      </section>
      <section className="grid min-w-0 gap-4">
        <h2 className="text-lg font-semibold">Physical rooms</h2>
        <RoomsTable rooms={rooms} types={roomTypes.map((t) => ({ id: t.id, name: t.name }))} canManage={canManage} canStatus={canStatus} />
      </section>
    </div>
  );
}

export default function RoomsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading rooms…</p>}>
      <Rooms />
    </Suspense>
  );
}
