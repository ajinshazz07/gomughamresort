"use client";

import Image from "next/image";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import type { MediaItem } from "@/lib/media-url";

export type MediaOption = MediaItem & { fileName: string };

type Props = {
  label: string;
  media: MediaOption[];
  value: string[];
  onChange: (ids: string[]) => void;
  multiple?: boolean;
};

function Thumb({ item }: { item: MediaOption }) {
  return (
    <div className="relative size-20 overflow-hidden rounded-md bg-muted">
      <Image src={item.url} alt={item.alt} fill sizes="80px" className="object-cover" />
    </div>
  );
}

/** Pick one or several images from the media library. Values are media ids. */
export function MediaPicker({ label, media, value, onChange, multiple = false }: Props) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const byId = new Map(media.map((m) => [m.id, m]));
  const selected = value.map((id) => byId.get(id)).filter((m): m is MediaOption => Boolean(m));
  const missing = value.length - selected.length;

  function toggle(id: string) {
    if (!multiple) {
      onChange([id]);
      setOpen(false);
      return;
    }
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  }

  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium">{label}</legend>
      {selected.length ? (
        <ul className="flex flex-wrap gap-3" aria-label={`${label}: chosen`}>
          {selected.map((item) => (
            <li key={item.id} className="grid justify-items-start gap-1">
              <Thumb item={item} />
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange(value.filter((v) => v !== item.id))}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No image chosen.</p>
      )}
      {missing > 0 ? <p className="text-sm text-destructive">{missing} chosen image(s) were deleted from the library.</p> : null}
      <div>
        <Button type="button" variant="outline" size="sm" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
          {open ? "Close library" : multiple ? "Choose images" : "Choose image"}
        </Button>
      </div>
      {open ? (
        <div id={panelId} className="rounded-lg border p-3">
          {media.length ? (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5" aria-label="Media library choices">
              {media.map((item) => {
                const isSelected = value.includes(item.id);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={`${isSelected ? "Unselect" : "Select"} ${item.alt || item.fileName}`}
                      onClick={() => toggle(item.id)}
                      className={`relative block aspect-square w-full overflow-hidden rounded-md border-2 ${isSelected ? "border-primary" : "border-transparent"}`}
                    >
                      <Image src={item.url} alt="" fill sizes="120px" className="object-cover" />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">The library is empty. Upload images on the Media tab first.</p>
          )}
        </div>
      ) : null}
    </fieldset>
  );
}
