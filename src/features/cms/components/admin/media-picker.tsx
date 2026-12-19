"use client";

import Image from "next/image";
import { useId, useRef, useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { FormMessage } from "@/shared/ui/form-message";
import type { MediaItem } from "@/shared/lib/media-url";
import { uploadAndChooseMediaAction } from "@/app/admin/(panel)/cms/media/actions";
import { DeletePhoto } from "./delete-photo";
import { imageFormData } from "./image-dimensions";
import { MAX_IMAGE_BYTES, TOO_BIG_MESSAGE } from "./upload-limits";

export type MediaOption = MediaItem & { fileName: string };

type Props = {
  label: string;
  media: MediaOption[];
  value: string[];
  onChange: (ids: string[]) => void;
  multiple?: boolean;
  /** Only the Choose button and library: the caller shows the current photo itself. */
  bare?: boolean;
  /** Show a Delete button under each library photo. */
  canDelete?: boolean;
  /** Called after a photo is deleted, so the page can drop it from its own list. */
  onDeleted?: (id: string) => void;
};

function Thumb({ item }: { item: MediaOption }) {
  return (
    <div className="relative size-20 overflow-hidden rounded-md bg-muted">
      <Image src={item.url} alt={item.alt} fill sizes="80px" className="object-cover" />
    </div>
  );
}

const IMAGE_TYPES = "image/jpeg,image/png,image/webp,image/avif";

/**
 * Upload from the computer or phone without leaving the form. Not a <form>: the picker sits inside
 * other forms, so Enter and the button upload here instead of submitting the outer form.
 */
function UploadFromDevice({ onUploaded }: { onUploaded: (item: MediaOption) => void }) {
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [alt, setAlt] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function upload() {
    const file = fileRef.current?.files?.[0];
    setError(null);
    if (!file) return setError("Choose a photo from this device first.");
    if (file.size > MAX_IMAGE_BYTES) return setError(TOO_BIG_MESSAGE);
    startTransition(async () => {
      try {
        const result = await uploadAndChooseMediaAction(await imageFormData(file, { altText: alt }));
        if (!result.ok) return setError(result.error);
        if (fileRef.current) fileRef.current.value = "";
        setAlt("");
        onUploaded(result.item);
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  }

  return (
    <div className="grid gap-3 border-t pt-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <div className="grid gap-2">
        <Label htmlFor={`${id}-file`}>Upload from this device</Label>
        <Input id={`${id}-file`} ref={fileRef} type="file" accept={IMAGE_TYPES} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-alt`}>Describe the photo</Label>
        <Input
          id={`${id}-alt`}
          value={alt}
          maxLength={250}
          placeholder="e.g. Pool at sunset"
          onChange={(e) => setAlt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              upload();
            }
          }}
        />
      </div>
      <Button type="button" variant="secondary" disabled={pending} onClick={upload}>
        {pending ? "Uploading…" : "Upload and use"}
      </Button>
      <p className="text-xs text-muted-foreground sm:col-span-3">JPEG, PNG, WebP or AVIF, up to 5 MB. It is also added to the media library.</p>
      {error ? <div className="sm:col-span-3"><FormMessage error={error} message={null} /></div> : null}
    </div>
  );
}

/** Pick one or several images from the media library, or upload a new one. Values are media ids. */
export function MediaPicker({ label, media, value, onChange, multiple = false, bare = false, canDelete = false, onDeleted }: Props) {
  const [open, setOpen] = useState(false);
  const [uploaded, setUploaded] = useState<MediaOption[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [gone, setGone] = useState<string[]>([]);
  const panelId = useId();
  // Images uploaded here show at once, before the page's library list refreshes.
  const library = [...uploaded.filter((u) => !media.some((m) => m.id === u.id)), ...media].filter((m) => !gone.includes(m.id));
  const byId = new Map(library.map((m) => [m.id, m]));
  const selected = value.map((id) => byId.get(id)).filter((m): m is MediaOption => Boolean(m));
  const missing = value.length - selected.length;

  function chooseUploaded(item: MediaOption) {
    setUploaded((list) => [item, ...list]);
    setNotice("Uploaded and chosen.");
    if (multiple) {
      onChange([...value, item.id]);
    } else {
      onChange([item.id]);
      setOpen(false);
    }
  }

  function toggle(id: string) {
    setNotice(null);
    if (!multiple) {
      onChange([id]);
      setOpen(false);
      return;
    }
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  }

  return (
    <fieldset className="grid gap-2">
      <legend className={bare ? "sr-only" : "text-sm font-medium"}>{label}</legend>
      {bare ? null : selected.length ? (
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
      {notice ? <FormMessage error={null} message={notice} /> : null}
      {!bare && missing > 0 ? <p className="text-sm text-destructive">{missing} chosen image(s) were deleted from the library.</p> : null}
      <div>
        <Button type="button" variant="outline" size="sm" aria-expanded={open} aria-controls={panelId} onClick={() => { setNotice(null); setOpen((o) => !o); }}>
          {open ? "Close library" : multiple ? "Choose images" : "Choose image"}
        </Button>
      </div>
      {open ? (
        <div id={panelId} className="grid gap-3 rounded-lg border p-3">
          <ol className="list-decimal pl-5 text-xs text-muted-foreground">
            <li>Click a photo in the library to use it.</li>
            <li>Can’t find the one you want? Upload it from this device at the bottom.</li>
            {canDelete ? <li>To remove a photo from the library for good, press Delete under it.</li> : null}
          </ol>
          {library.length ? (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5" aria-label="Media library choices">
              {library.map((item) => {
                const isSelected = value.includes(item.id);
                return (
                  <li key={item.id} className="grid gap-1">
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={`${isSelected ? "Unselect" : "Select"} ${item.alt || item.fileName}`}
                      onClick={() => toggle(item.id)}
                      className={`relative block aspect-square w-full overflow-hidden rounded-md border-2 ${isSelected ? "border-primary" : "border-transparent"}`}
                    >
                      <Image src={item.url} alt="" fill sizes="120px" className="object-cover" />
                    </button>
                    {canDelete && !isSelected ? <DeletePhoto id={item.id} size="xs" onDeleted={(id) => { setGone((g) => [...g, id]); onDeleted?.(id); }} /> : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">The library is empty. Upload a photo below.</p>
          )}
          <UploadFromDevice onUploaded={chooseUploaded} />
        </div>
      ) : null}
    </fieldset>
  );
}
