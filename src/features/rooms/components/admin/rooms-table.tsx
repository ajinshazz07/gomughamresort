"use client";

import { useId, useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { FormMessage } from "@/shared/ui/form-message";
import { useActionForm } from "@/shared/hooks/use-action-form";
import { Label } from "@/shared/ui/label";
import { ROOM_STATUS_LABELS, ROOM_STATUSES, roomSchema, type RoomInput, type RoomStatus } from "@/features/rooms/schemas/schemas";
import type { ActionResult } from "@/features/auth/schemas/auth";
import { createRoomAction, setRoomStatusAction, updateRoomAction } from "@/app/admin/(panel)/rooms/actions";
import type { AdminRoom } from "@/features/rooms/services/rooms.service";

type TypeOption = { id: string; name: string };

const selectClass = "h-8 rounded-lg border border-input bg-transparent px-2 text-sm";

function RoomForm({ label, defaults, types, submitLabel, onSave, onDone }: {
  label: string; defaults: RoomInput; types: TypeOption[]; submitLabel: string;
  onSave: (v: RoomInput) => Promise<ActionResult>; onDone?: () => void;
}) {
  const { form, onSubmit, pending, error, message } = useActionForm(roomSchema, defaults, async (v) => {
    const r = await onSave(v);
    if (r.ok) onDone?.();
    return r;
  });
  const { errors } = form.formState;
  const id = useId();
  return (
    <form aria-label={label} onSubmit={onSubmit} noValidate className="grid gap-3 sm:grid-cols-[1fr_8rem_6rem_1fr_auto] sm:items-end">
      <div className="grid gap-2">
        <Label htmlFor={`${id}-type`}>Room type</Label>
        <select id={`${id}-type`} className={selectClass} {...form.register("roomTypeId")}>
          <option value="">Choose…</option>
          {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        {errors.roomTypeId ? <p className="text-sm text-destructive">{errors.roomTypeId.message}</p> : null}
      </div>
      <FormField id={`${id}-number`} label="Room number" maxLength={10} {...form.register("roomNumber")} error={errors.roomNumber?.message} />
      <FormField id={`${id}-floor`} label="Floor" maxLength={20} {...form.register("floor")} error={errors.floor?.message} />
      <FormField id={`${id}-notes`} label="Notes" maxLength={500} {...form.register("notes")} error={errors.notes?.message} />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : submitLabel}</Button>
        {onDone ? <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button> : null}
      </div>
      <div className="sm:col-span-5">
        <FormMessage error={errors.roomNumber ? null : error} message={message} />
      </div>
    </form>
  );
}

function StatusSelect({ room, canManage }: { room: AdminRoom; canManage: boolean }) {
  const [pending, startTransition] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const options = ROOM_STATUSES.filter((s) => canManage || s !== "retired" || room.status === "retired");
  const locked = room.status === "retired" && !canManage;
  return (
    <div className="flex items-center gap-2">
      <select
        aria-label={`Status for room ${room.roomNumber}`}
        className={selectClass}
        defaultValue={room.status}
        disabled={pending || locked}
        onChange={(e) => {
          const status = e.target.value as RoomStatus;
          setNote(null);
          startTransition(async () => {
            try {
              const r = await setRoomStatusAction(room.id, status);
              setNote(r.ok ? { ok: true, text: "Saved" } : { ok: false, text: r.error });
            } catch {
              setNote({ ok: false, text: "Something went wrong. Please try again." });
            }
          });
        }}
      >
        {options.map((s) => <option key={s} value={s}>{ROOM_STATUS_LABELS[s]}</option>)}
      </select>
      {note ? <span role={note.ok ? "status" : "alert"} className={`text-xs ${note.ok ? "text-muted-foreground" : "text-destructive"}`}>{note.text}</span> : null}
    </div>
  );
}

function RoomRow({ room, types, canManage, canStatus }: { room: AdminRoom; types: TypeOption[]; canManage: boolean; canStatus: boolean }) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <tr>
        <td colSpan={canManage ? 6 : 5} className="p-3">
          <RoomForm
            label={`Edit room ${room.roomNumber}`}
            defaults={{ roomTypeId: room.roomTypeId, roomNumber: room.roomNumber, floor: room.floor, notes: room.notes }}
            types={types}
            submitLabel="Save room"
            onSave={(v) => updateRoomAction(room.id, v)}
            onDone={() => setEditing(false)}
          />
        </td>
      </tr>
    );
  }
  return (
    <tr className={room.status === "retired" ? "text-muted-foreground" : undefined}>
      <td className="p-3 font-medium">{room.roomNumber}</td>
      <td className="p-3">{room.roomTypeName}</td>
      <td className="p-3">{room.floor}</td>
      <td className="p-3">{canStatus ? <StatusSelect room={room} canManage={canManage} /> : ROOM_STATUS_LABELS[room.status]}</td>
      <td className="p-3 text-sm">{room.notes}</td>
      {canManage ? (
        <td className="p-3 text-right">
          <Button type="button" size="sm" variant="outline" onClick={() => setEditing(true)}>Edit</Button>
        </td>
      ) : null}
    </tr>
  );
}

/** After a room is added the form remounts empty, keeping the chosen room type. */
function AddRoom({ types }: { types: TypeOption[] }) {
  const [round, setRound] = useState({ key: 0, roomTypeId: "", message: "" });
  return (
    <div className="grid gap-2">
      <RoomForm
        key={round.key}
        label="Add room"
        defaults={{ roomTypeId: round.roomTypeId, roomNumber: "", floor: "", notes: "" }}
        types={types}
        submitLabel="Add room"
        onSave={async (v) => {
          const r = await createRoomAction(v);
          if (r.ok) setRound((p) => ({ key: p.key + 1, roomTypeId: v.roomTypeId, message: r.message ?? "" }));
          return r;
        }}
      />
      {round.message ? <p role="status" className="text-sm text-muted-foreground">{round.message}</p> : null}
    </div>
  );
}

export function RoomsTable({ rooms, types, canManage, canStatus }: { rooms: AdminRoom[]; types: TypeOption[]; canManage: boolean; canStatus: boolean }) {
  return (
    <div className="grid min-w-0 gap-4">
      {canManage ? <AddRoom types={types} /> : null}
      {rooms.length ? (
        <div className="relative min-w-0 overflow-x-auto rounded-xl border">
          <table aria-label="Physical rooms" className="w-full min-w-[40rem] text-left text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th scope="col" className="p-3">Room</th>
                <th scope="col" className="p-3">Type</th>
                <th scope="col" className="p-3">Floor</th>
                <th scope="col" className="p-3">Status</th>
                <th scope="col" className="p-3">Notes</th>
                {canManage ? <th scope="col" className="p-3"><span className="sr-only">Actions</span></th> : null}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rooms.map((r) => <RoomRow key={r.id} room={r} types={types} canManage={canManage} canStatus={canStatus} />)}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No physical rooms yet.</p>
      )}
      <p className="text-xs text-muted-foreground">
        Out of order here is for housekeeping. To stop selling rooms on certain dates, use Inventory.
      </p>
    </div>
  );
}
