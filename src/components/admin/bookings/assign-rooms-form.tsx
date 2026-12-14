"use client";

import { Button } from "@/components/ui/button";

/** Checkboxes for the rooms of this type that are free on every night of the stay; exactly `roomsCount` are needed. */
export function AssignRoomsForm({ roomsCount, rooms, assigned, pending, onAssign }: {
  roomsCount: number;
  rooms: { id: string; roomNumber: string }[];
  assigned: string[];
  pending: boolean;
  onAssign: (roomIds: string[]) => void;
}) {
  return (
    <form
      aria-label="Assign rooms"
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onAssign(new FormData(e.currentTarget).getAll("roomId").map(String));
      }}
    >
      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">Rooms (choose {roomsCount})</legend>
        {rooms.length ? (
          <div className="flex flex-wrap gap-4">
            {rooms.map((r) => (
              <label key={r.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="roomId" value={r.id} defaultChecked={assigned.includes(r.id)} className="size-4" />
                Room {r.roomNumber}
              </label>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No free rooms of this type for these dates.</p>
        )}
      </fieldset>
      <Button type="submit" variant="outline" disabled={pending || !rooms.length} className="justify-self-start">
        Assign rooms
      </Button>
    </form>
  );
}
