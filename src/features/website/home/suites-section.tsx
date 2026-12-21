import { ArrowRightIcon } from "@/shared/ui/icons";
import Image from "next/image";
import Link from "next/link";
import { roomFallbackImage } from "@/features/rooms/lib/room-visuals";
import { RoomOffer, StaySummary } from "@/features/website/home/room-offer";
import { getPublicRoomTypes } from "@/features/rooms/services/public-rooms.service";

/** The accommodation cards, one per live room type. Occupancy, amenities and photos come from the rooms set up in the admin. */
export async function SuitesSection() {
  const rooms = await getPublicRoomTypes();
  if (!rooms.length) return null;
  return (
    <section id="accommodation" aria-labelledby="accommodation-heading" className="bg-kr-ivory py-20 text-kr-charcoal md:py-28">
      <div className="mx-auto max-w-[1200px] px-4 md:px-6">
        <p className="eyebrow text-kr-secondary">Accommodation</p>
        <h2 id="accommodation-heading" className="ed-h2 mt-4 max-w-2xl">Rooms, Cottages & Suites</h2>
        <p className="mt-4 max-w-xl font-kr-label text-[15px] leading-[1.8] font-light text-kr-charcoal/80">Each room faces the sea or the garden and has its own quiet sit-out.</p>
        <StaySummary />
        <div className="mt-14 space-y-16 md:mt-16 lg:space-y-24">
          {rooms.map((r, i) => {
            const img = r.images[0] ?? roomFallbackImage(r.slug, r.name);
            const flip = i % 2 === 1;
            return (
              <article key={r.id} className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-14">
                <div className={`relative aspect-[4/3] overflow-hidden rounded-media bg-kr-sand lg:col-span-7 ${flip ? "lg:order-2" : "lg:order-1"}`}>
                  {img ? <Image src={img.url} alt={img.alt} fill sizes="(min-width: 1024px) 700px, 100vw" className="object-cover" /> : null}
                </div>
                <div className={`lg:col-span-5 ${flip ? "lg:order-1 lg:pr-4" : "lg:order-2 lg:pl-4"}`}>
                  <p className="eyebrow mb-3 text-[0.625rem] text-kr-secondary">0{i + 1}</p>
                  <h3 className="ed-h3">{r.name}</h3>
                  {r.description ? <p className="mt-4 font-kr-label text-sm leading-[1.8] font-light text-kr-charcoal/75 sm:text-[15px]">{r.description}</p> : null}
                  <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-kr-sand py-5 font-kr-label text-xs">
                    <div><dt className="text-[10px] tracking-[0.18em] text-kr-charcoal/60 uppercase">Occupancy</dt><dd className="mt-1 font-medium">Up to {r.maxOccupancy} guests</dd></div>
                    <div><dt className="text-[10px] tracking-[0.18em] text-kr-charcoal/60 uppercase">Adults / children</dt><dd className="mt-1 font-medium">{r.maxAdults} / {r.maxChildren}</dd></div>
                  </dl>
                  {r.amenities.length ? (
                    <ul className="mt-6 space-y-2 font-kr-label text-xs text-kr-charcoal/85">
                      {r.amenities.slice(0, 6).map((a) => (
                        <li key={a} className="flex items-center gap-3"><span className="h-px w-3 shrink-0 bg-kr-secondary" aria-hidden="true" /><span>{a}</span></li>
                      ))}
                    </ul>
                  ) : null}
                  <RoomOffer slug={r.slug} />
                  <div className="mt-8 flex flex-wrap items-center gap-5">
                    <Link href={`/rooms/${r.slug}`} className="inline-flex items-center gap-2.5 rounded-full bg-kr-forest px-6 py-3.5 text-[11px] font-medium tracking-[0.2em] text-kr-ivory uppercase transition-colors hover:bg-kr-charcoal">
                      Explore suite <ArrowRightIcon className="size-4" aria-hidden="true" />
                    </Link>
                    <Link href={`/rooms/${r.slug}`} className="border-b border-kr-charcoal/40 pb-1 text-[11px] font-medium tracking-[0.2em] uppercase transition-colors hover:border-kr-charcoal">Photos & details</Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
