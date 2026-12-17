import Link from "next/link";
import { CmsImage } from "@/features/cms/components/website/cms-image";
import type { PublicRoomType } from "@/features/rooms/services/public-rooms.service";

export function guestsLine(t: Pick<PublicRoomType, "maxOccupancy">): string {
  return t.maxOccupancy === 1 ? "Up to 1 guest" : `Up to ${t.maxOccupancy} guests`;
}

/** Cards linking to /rooms/<slug>. `headingLevel` keeps the page outline right (h2 on /rooms, h3 in a section). */
export function RoomCardList({ roomTypes, headingLevel = 2, label = "Rooms" }: { roomTypes: PublicRoomType[]; headingLevel?: 2 | 3; label?: string }) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <ul aria-label={label} className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {roomTypes.map((t) => (
        <li key={t.id} className="overflow-hidden rounded-xl border">
          <div className="relative aspect-[4/3] bg-muted">
            <CmsImage media={t.images[0]} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" />
          </div>
          <div className="grid gap-2 p-5">
            <Heading className="text-lg font-medium">
              <Link href={`/rooms/${t.slug}`} className="hover:underline">{t.name}</Link>
            </Heading>
            <p className="text-sm text-muted-foreground">{guestsLine(t)}</p>
            {t.amenities.length ? (
              <ul aria-label={`${t.name} amenities`} className="flex flex-wrap gap-1.5">
                {t.amenities.slice(0, 6).map((a) => (
                  <li key={a} className="rounded-full bg-muted px-2 py-0.5 text-xs">{a}</li>
                ))}
              </ul>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
