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
    <section className="mx-auto max-w-6xl px-6 py-12">
      {content.heading ? <Heading className="mb-6 text-2xl font-semibold">{content.heading}</Heading> : null}
      <RoomCardList roomTypes={roomTypes} headingLevel={3} label={content.heading || "Rooms"} />
    </section>
  );
}
