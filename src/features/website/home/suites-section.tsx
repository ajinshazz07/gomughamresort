import { ArrowRightIcon } from "@/shared/ui/icons";
import Image from "next/image";
import { CardRow } from "@/features/website/home/card-row";
import { SearchLink } from "@/features/website/components/search-link";
import { roomFallbackImage } from "@/features/rooms/lib/room-visuals";
import { RoomOffer, StaySummary } from "@/features/website/home/room-offer";
import { plural } from "@/shared/lib/format";
import { getPublicRoomTypes } from "@/features/rooms/services/public-rooms.service";

/** The accommodation cards, one per live room type. Occupancy, amenities and photos come from the rooms set up in the admin. */
export async function SuitesSection() {
  const rooms = await getPublicRoomTypes();
  if (!rooms.length) return null;
  return (
    <section id="accommodation" aria-labelledby="accommodation-heading" className="bg-kr-ivory py-14 text-kr-charcoal md:py-16">
      <div className="mx-auto max-w-[1200px] px-4 md:px-6">
        <p className="eyebrow text-kr-secondary">Accommodation</p>
        <h2 id="accommodation-heading" className="ed-h2 mt-4 max-w-2xl">Rooms, Cottages & Suites</h2>
        <p className="mt-4 max-w-xl font-kr-label text-[15px] leading-[1.8] font-light text-kr-charcoal/80">Each room faces the sea or the garden and has its own quiet sit-out.</p>
        <StaySummary />
        <CardRow className="-mx-4 mt-10 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-2 md:gap-6 md:overflow-visible md:px-0 lg:grid-cols-3">
          {rooms.map((r) => {
            const img = r.images[0] ?? roomFallbackImage(r.slug, r.name);
            return (
              <article key={r.id} className="flex w-[82%] shrink-0 snap-start flex-col overflow-hidden rounded-media border border-kr-sand md:w-auto">
                <div className="relative aspect-[3/2] bg-kr-sand">
                  {img ? <Image src={img.url} alt={img.alt} fill sizes="(min-width: 1024px) 370px, (min-width: 768px) 50vw, 82vw" className="object-cover" /> : null}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="ed-h3">{r.name}</h3>
                  {r.description ? <p className="mt-2 line-clamp-2 font-kr-label text-sm leading-[1.8] font-light text-kr-charcoal/75">{r.description}</p> : null}
                  <p className="mt-3 font-kr-label text-xs font-medium">
                    Up to {plural(r.maxOccupancy, "guest")} · {plural(r.maxAdults, "adult")}, {plural(r.maxChildren, "child", "children")}
                  </p>
                  {r.amenities.length ? (
                    <ul className="mt-2 flex flex-wrap font-kr-label text-xs leading-5 text-kr-charcoal/75">
                      {r.amenities.slice(0, 3).map((a) => (
                        <li key={a} className="not-last:after:mx-1.5 not-last:after:content-['·']">{a}</li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="mt-auto flex flex-col pt-4">
                    <RoomOffer slug={r.slug}>
                      <SearchLink href={`/rooms/${r.slug}`} className="inline-flex items-center gap-2.5 rounded-full border border-kr-forest px-5 py-[11px] text-[11px] font-medium tracking-[0.2em] text-kr-forest uppercase transition-colors hover:bg-kr-forest hover:text-kr-ivory">
                        Explore suite <ArrowRightIcon className="size-4" aria-hidden="true" />
                      </SearchLink>
                    </RoomOffer>
                  </div>
                </div>
              </article>
            );
          })}
        </CardRow>
      </div>
    </section>
  );
}
