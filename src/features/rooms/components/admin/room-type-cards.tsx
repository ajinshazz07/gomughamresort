import Link from "next/link";
import { buttonVariants } from "@/shared/ui/button";
import type { AdminRoomType } from "@/features/rooms/services/room-types.service";

export function RoomTypeCards({ roomTypes, canManage }: { roomTypes: AdminRoomType[]; canManage: boolean }) {
  if (!roomTypes.length) return <p className="text-sm text-muted-foreground">No room types yet.</p>;
  return (
    <ul aria-label="Room types" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {roomTypes.map((t) => (
        <li key={t.id} className="grid gap-2 rounded-xl border p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-medium">{t.name}</h3>
            <span className={`rounded-full px-2 py-0.5 text-xs ${t.active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
              {t.active ? "Active" : "Hidden"}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Up to {t.maxOccupancy} guests · {t.maxAdults} adults, {t.maxChildren} children
          </p>
          <p className="text-sm">{t.roomCount === 1 ? "1 room" : `${t.roomCount} rooms`}</p>
          {canManage ? (
            <Link href={`/admin/rooms/types/${t.id}`} className={buttonVariants({ variant: "outline", size: "sm", className: "justify-self-start" })}>
              Edit
            </Link>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
