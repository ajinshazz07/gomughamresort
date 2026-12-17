import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/shared/ui/button";
import { CmsImage } from "@/features/cms/components/website/cms-image";
import { guestsLine } from "@/features/rooms/components/website/room-card-list";
import { MEAL_PLAN_LABELS } from "@/features/rooms/lib/meal-plans";
import { getPublicRoomType } from "@/features/rooms/services/public-rooms.service";

// The address decides between a room and a 404 (as /[slug]). Room data is cached (tag 'rooms').
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/rooms/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const room = await getPublicRoomType(slug);
  if (!room) return {};
  return {
    title: room.name,
    description: room.description.slice(0, 160) || `${room.name} at Gomugham.`,
    alternates: { canonical: `/rooms/${room.slug}` },
    openGraph: room.images[0] ? { images: [{ url: room.images[0].url, alt: room.images[0].alt }] } : undefined,
  };
}

export default async function RoomPage({ params }: PageProps<"/rooms/[slug]">) {
  const { slug } = await params;
  const room = await getPublicRoomType(slug);
  if (!room) notFound();
  const [cover, ...rest] = room.images;

  return (
    <article className="mx-auto grid max-w-5xl gap-8 px-6 py-12">
      <h1 className="wordmark text-2xl leading-tight md:text-4xl">{room.name}</h1>
      {cover ? (
        <div className="grid gap-3">
          <div className="relative aspect-[16/9] overflow-hidden rounded-xl bg-muted">
            <CmsImage media={cover} preload sizes="(min-width: 1024px) 64rem, 100vw" />
          </div>
          {rest.length ? (
            <ul aria-label="More photos" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {rest.map((m) => (
                <li key={m.id} className="relative aspect-[4/3] overflow-hidden rounded-lg bg-muted">
                  <CmsImage media={m} sizes="(min-width: 640px) 25vw, 50vw" />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <div className="grid gap-8 md:grid-cols-[2fr_1fr]">
        <div className="grid content-start gap-4">
          {room.description ? <p className="whitespace-pre-line leading-relaxed">{room.description}</p> : null}
          {room.amenities.length ? (
            <section className="grid gap-2">
              <h2 className="text-lg font-semibold">Amenities</h2>
              <ul className="grid list-disc gap-1 pl-5 sm:grid-cols-2">
                {room.amenities.map((a) => <li key={a}>{a}</li>)}
              </ul>
            </section>
          ) : null}
        </div>
        <aside className="grid content-start gap-4">
          <Link href={`/book?roomType=${room.slug}`} className={buttonVariants({ size: "lg" })}>
            Check availability
          </Link>
          <section className="grid gap-1 rounded-xl border p-4">
            <h2 className="font-semibold">Who can stay</h2>
            <p>{guestsLine(room)}</p>
            <p className="text-sm text-muted-foreground">
              At most {room.maxAdults} {room.maxAdults === 1 ? "adult" : "adults"} and {room.maxChildren} {room.maxChildren === 1 ? "child" : "children"}
            </p>
          </section>
          {room.ratePlans.length ? (
            <section className="grid gap-3 rounded-xl border p-4">
              <h2 className="font-semibold">Ways to stay</h2>
              <ul className="grid gap-3">
                {room.ratePlans.map((p) => (
                  <li key={p.id} className="grid gap-0.5">
                    <span className="font-medium">{p.name}</span>
                    <span className="text-sm text-muted-foreground">{MEAL_PLAN_LABELS[p.mealPlan]}</span>
                    {p.cancellationPolicy ? <span className="text-sm">{p.cancellationPolicy}</span> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </article>
  );
}
