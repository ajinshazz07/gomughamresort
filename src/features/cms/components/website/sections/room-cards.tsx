import { RoomCardList } from "@/features/rooms/components/website/room-card-list";
import { getPublicRoomTypes } from "@/features/rooms/services/public-rooms.service";
import type { SectionProps } from "./types";

export async function RoomCardsSection({ content, first }: SectionProps<"room_cards">) {
  const all = await getPublicRoomTypes();
  // Chosen types in the editor's order; none chosen = every active type. Hidden types are not in `all`.
  const roomTypes = content.roomTypeIds.length
    ? content.roomTypeIds.map((id) => all.find((t) => t.id === id)).filter((t) => t !== undefined)
    : all;
  if (!roomTypes.length) return null;
  const Heading = first ? "h1" : "h2";
  return (
    <section className="mx-auto max-w-[1200px] px-4 pb-12 md:px-6">
      {content.heading ? <Heading className="mb-6 font-kr-display text-[26px] leading-8 font-medium tracking-[-0.01em] text-kr-on-surface md:text-[34px] md:leading-10">{content.heading}</Heading> : null}
      <RoomCardList roomTypes={roomTypes} headingLevel={3} label={content.heading || "Rooms"} />
    </section>
  );
}
