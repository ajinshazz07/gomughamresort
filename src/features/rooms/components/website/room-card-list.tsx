import { SearchLink } from "@/features/website/components/search-link";
import { CmsImage } from "@/features/cms/components/website/cms-image";
import { amenityIcon, roomFallbackImage } from "@/features/rooms/lib/room-visuals";
import type { PublicRoomType } from "@/features/rooms/services/public-rooms.service";

export function guestsLine(t: Pick<PublicRoomType, "maxOccupancy">): string {
  return t.maxOccupancy === 1 ? "Up to 1 guest" : `Up to ${t.maxOccupancy} guests`;
}

/** Cards linking to /rooms/<slug>. `headingLevel` keeps the page outline right (h2 on /rooms, h3 in a section). */
export function RoomCardList({ roomTypes, headingLevel = 2, label = "Rooms" }: { roomTypes: PublicRoomType[]; headingLevel?: 2 | 3; label?: string }) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <ul aria-label={label} className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-3">
      {roomTypes.map((t) => (
        <li key={t.id} className="flex">
          <SearchLink
            href={`/rooms/${t.slug}`}
            className="group flex h-full w-full flex-col overflow-hidden rounded-card border border-kr-outline-variant bg-kr-surface-lowest transition-colors duration-100 hover:border-kr-primary"
          >
            <div className="relative aspect-[4/3] overflow-hidden rounded-media bg-kr-surface-low">
              <CmsImage media={t.images[0] ?? roomFallbackImage(t.slug, t.name)} sizes="(min-width: 768px) 33vw, 100vw" />
            </div>
            <div className="flex flex-1 flex-col justify-between gap-4 p-6">
              <div className="flex flex-col gap-1">
                <Heading className="font-kr-display text-2xl leading-[30px] font-medium tracking-[-0.01em] text-kr-on-surface transition-colors duration-100 group-hover:text-kr-primary">
                  {t.name}
                </Heading>
                <p className="font-kr-body text-sm font-medium text-kr-on-surface-variant">{guestsLine(t)}</p>
              </div>
              {t.amenities.length ? (
                <ul aria-label={`${t.name} amenities`} className="grid grid-cols-2 gap-2 border-t border-kr-outline-variant pt-4">
                  {t.amenities.slice(0, 4).map((a) => {
                    const Icon = amenityIcon(a);
                    return (
                      <li key={a} className="flex items-center gap-1 font-kr-body text-sm text-kr-on-surface-variant">
                        <Icon weight="duotone" className="size-5 shrink-0 text-kr-primary" aria-hidden="true" />
                        <span>{a}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          </SearchLink>
        </li>
      ))}
    </ul>
  );
}
