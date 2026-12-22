import type { Metadata } from "next";
import Link from "next/link";
import { SearchLink } from "@/features/website/components/search-link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/shared/ui/button";
import { ArrowLeftIcon, UsersIcon } from "@/shared/ui/icons";
import { RoomGallery } from "@/features/rooms/components/website/room-gallery";
import { RoomCardList } from "@/features/rooms/components/website/room-card-list";
import { amenityIcon, roomFallbackGallery } from "@/features/rooms/lib/room-visuals";
import { guestsLine } from "@/features/rooms/components/website/room-card-list";
import { MEAL_PLAN_LABELS } from "@/features/rooms/lib/meal-plans";
import { getPublicRoomType, getPublicRoomTypes } from "@/features/rooms/services/public-rooms.service";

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
    openGraph: (room.images[0] ?? roomFallbackGallery(room.slug, room.name)[0]) ? { images: [room.images[0] ?? roomFallbackGallery(room.slug, room.name)[0]].map((m) => ({ url: m.url, alt: m.alt })) } : undefined,
  };
}

export default async function RoomPage({ params }: PageProps<"/rooms/[slug]">) {
  const { slug } = await params;
  const [room, all] = await Promise.all([getPublicRoomType(slug), getPublicRoomTypes()]);
  if (!room) notFound();
  const photos = room.images.length ? room.images : roomFallbackGallery(room.slug, room.name);
  const others = all.filter((r) => r.slug !== room.slug);
  const bookHref = `/book/room/${room.slug}`;

  return (
    <article className="mx-auto grid max-w-6xl gap-8 px-6 py-8 pb-28 md:py-12 lg:pb-12">
      <div className="grid gap-4">
        <Link href="/#accommodation" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-4" aria-hidden="true" /> Back to accommodation
        </Link>
        <h1 className="wordmark text-2xl leading-tight md:text-4xl">{room.name}</h1>
        <p className="inline-flex items-center gap-2 text-sm text-muted-foreground"><UsersIcon className="size-4" aria-hidden="true" />{guestsLine(room)}</p>
      </div>
      <RoomGallery images={photos} name={room.name} />
      <div className="grid gap-8 lg:grid-cols-[2fr_1fr] lg:items-start">
        <div className="grid content-start gap-8">
          {room.description ? <p className="whitespace-pre-line leading-relaxed">{room.description}</p> : null}
          {room.amenities.length ? (
            <section className="grid gap-3">
              <h2 className="text-lg font-semibold">What this room offers</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {room.amenities.map((a) => {
                  const Icon = amenityIcon(a);
                  return <li key={a} className="flex items-center gap-3 rounded-full bg-kr-lilac/40 px-4 py-2.5"><Icon weight="duotone" className="size-5 shrink-0 text-kr-primary" aria-hidden="true" />{a}</li>;
                })}
              </ul>
            </section>
          ) : null}
          <section className="grid gap-1 rounded-card bg-kr-mint/50 p-5">
            <h2 className="font-semibold">Who can stay</h2>
            <p>{guestsLine(room)}</p>
            <p className="text-sm text-muted-foreground">
              At most {room.maxAdults} {room.maxAdults === 1 ? "adult" : "adults"} and {room.maxChildren} {room.maxChildren === 1 ? "child" : "children"}
            </p>
          </section>
        </div>
        <aside className="grid content-start gap-4 lg:sticky lg:top-28">
          <section className="grid gap-4 rounded-card border bg-card p-5 shadow-sm">
            <h2 className="font-semibold">Ways to stay</h2>
            {room.ratePlans.length ? (
              <ul className="grid gap-3">
                {room.ratePlans.map((p) => (
                  <li key={p.id} className="grid gap-0.5 border-b pb-3 last:border-0 last:pb-0">
                    <span className="font-medium">{p.name}</span>
                    <span className="text-sm text-muted-foreground">{MEAL_PLAN_LABELS[p.mealPlan]}</span>
                    {p.cancellationPolicy ? <span className="text-sm">{p.cancellationPolicy}</span> : null}
                  </li>
                ))}
              </ul>
            ) : null}
            <SearchLink href={bookHref} className={buttonVariants({ size: "lg" })}>Check dates</SearchLink>
          </section>
        </aside>
      </div>
      {others.length ? (
        <section className="grid gap-4 border-t pt-8">
          <h2 className="text-xl font-semibold">Other rooms</h2>
          <RoomCardList roomTypes={others} headingLevel={3} label="Other rooms" />
        </section>
      ) : null}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-card/95 p-3 backdrop-blur lg:hidden">
        <SearchLink href={bookHref} className={buttonVariants({ size: "lg" }) + " w-full"}>Check dates</SearchLink>
      </div>
    </article>
  );
}
