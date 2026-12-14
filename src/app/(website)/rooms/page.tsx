import type { Metadata } from "next";
import { RoomCardList } from "@/components/website/room-card-list";
import { getPublicRoomTypes } from "@/services/rooms/public-rooms.service";

export const metadata: Metadata = {
  title: "Rooms",
  description: "Rooms and cottages at Kovalam Resort.",
  alternates: { canonical: "/rooms" },
};

export default async function RoomsPage() {
  const roomTypes = await getPublicRoomTypes();
  return (
    <section className="mx-auto grid max-w-6xl gap-8 px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Our rooms</h1>
      {roomTypes.length ? <RoomCardList roomTypes={roomTypes} /> : <p className="text-muted-foreground">Room details are coming soon.</p>}
    </section>
  );
}
