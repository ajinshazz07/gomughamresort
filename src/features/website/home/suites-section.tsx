import Image from "next/image";
import Link from "next/link";
import { amenityIcon, roomFallbackImage } from "@/features/rooms/lib/room-visuals";
import { getPublicRoomTypes } from "@/features/rooms/services/public-rooms.service";

/** The accommodation cards, one per live room type. Occupancy, amenities and photos come from the rooms set up in the admin. */
export async function SuitesSection() {
  const rooms = await getPublicRoomTypes();
  if (!rooms.length) return null;
  return (
    <section id="accommodation" aria-labelledby="accommodation-heading" className="bg-kr-ivory py-24 text-kr-charcoal">
      <div className="mx-auto max-w-[1200px] px-4 md:px-6">
        <p className="eyebrow text-kr-secondary">Accommodation</p>
        <h2 id="accommodation-heading" className="ed-h2 mt-4">Rooms, Cottages & Suites</h2>
        <p className="mt-4 max-w-xl font-kr-label text-[15px] leading-relaxed font-light text-kr-charcoal/80">Each room faces the sea or the garden and has its own quiet sit-out.</p>
        <div className="mt-14 space-y-20">
          {rooms.map((r, i) => {
            const img = r.images[0] ?? roomFallbackImage(r.slug, r.name);
            return (
              <article key={r.id} className="grid items-center gap-10 lg:grid-cols-2">
                <div className={`relative aspect-[4/3] overflow-hidden bg-kr-sand ${i % 2 ? "lg:order-2" : ""}`}>
                  {img ? <Image src={img.url} alt={img.alt} fill sizes="(min-width: 1024px) 600px, 100vw" className="object-cover" /> : null}
                </div>
                <div>
                  <p className="eyebrow text-[0.625rem] text-kr-secondary">0{i + 1}</p>
                  <h3 className="ed-h3 mt-2">{r.name}</h3>
                  {r.description ? <p className="mt-4 font-kr-label text-[15px] leading-relaxed font-light text-kr-charcoal/80">{r.description}</p> : null}
                  <dl className="mt-6 grid grid-cols-2 gap-px bg-kr-sand">
                    <div className="bg-kr-ivory py-3 pr-4"><dt className="eyebrow text-[0.625rem] text-kr-charcoal/60">Occupancy</dt><dd className="mt-1 font-kr-label text-sm">Up to {r.maxOccupancy} guests</dd></div>
                    <div className="bg-kr-ivory py-3 pl-4"><dt className="eyebrow text-[0.625rem] text-kr-charcoal/60">Adults / children</dt><dd className="mt-1 font-kr-label text-sm">{r.maxAdults} / {r.maxChildren}</dd></div>
                  </dl>
                  {r.amenities.length ? (
                    <ul className="mt-6 grid gap-2 font-kr-label text-sm text-kr-charcoal/80 sm:grid-cols-2">
                      {r.amenities.slice(0, 6).map((a) => {
                        const Icon = amenityIcon(a);
                        return <li key={a} className="flex items-center gap-2"><Icon className="size-4 text-kr-secondary" aria-hidden="true" />{a}</li>;
                      })}
                    </ul>
                  ) : null}
                  <div className="mt-8 flex flex-wrap gap-3">
                    <Link href={`/rooms/${r.slug}`} className="eyebrow inline-flex min-h-12 w-full items-center justify-center border border-kr-charcoal px-8 transition-colors hover:bg-kr-charcoal hover:text-kr-ivory sm:w-auto">Explore suite</Link>
                    <Link href={`/book?roomType=${r.slug}`} className="eyebrow inline-flex min-h-12 w-full items-center justify-center bg-kr-forest px-8 text-kr-ivory transition-colors hover:bg-kr-charcoal sm:w-auto">Check dates</Link>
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
