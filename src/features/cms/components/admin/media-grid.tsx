"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { Button, buttonVariants } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { replaceMediaAction, updateAltTextAction } from "@/app/admin/(panel)/cms/media/actions";
import type { MediaListItem } from "@/features/cms/services/media.service";
import { DeletePhoto } from "./delete-photo";
import { imageFormData } from "./image-dimensions";
import { MAX_IMAGE_BYTES, TOO_BIG_MESSAGE } from "./upload-limits";

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function MediaCard({ item, canManage }: { item: MediaListItem; canManage: boolean }) {
  const [alt, setAlt] = useState(item.alt);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  function run(action: () => Promise<{ ok: boolean; error?: string; message?: string }>) {
    setError(null);
    setStatus(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) setStatus(result.message ?? null);
        else setError(result.error ?? "Something went wrong.");
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  }

  return (
    <li className="grid gap-3 rounded-xl border p-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-muted">
        <Image src={item.url} alt={item.alt} fill sizes="(min-width: 1024px) 25vw, 50vw" className="object-cover" />
      </div>
      <div className="text-xs text-muted-foreground">
        <p className="truncate" title={item.fileName}>{item.fileName}</p>
        <p>
          {item.width && item.height ? `${item.width} × ${item.height}` : "Size unknown"} · {formatSize(item.sizeBytes)}
        </p>
      </div>
      {canManage ? (
        <>
          <form
            className="grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => updateAltTextAction(item.id, alt));
            }}
          >
            <Label htmlFor={`alt-${item.id}`}>Alt text</Label>
            <p className="text-xs text-muted-foreground">A short description of the photo. Visitors who cannot see it, and search engines, rely on it.</p>
            <Input id={`alt-${item.id}`} value={alt} maxLength={250} onChange={(e) => setAlt(e.target.value)} />
            <Button type="submit" variant="outline" size="sm" disabled={pending || alt === item.alt}>
              Save alt text
            </Button>
          </form>
          <p className="text-xs text-muted-foreground">“Replace file” swaps the picture everywhere it is used. “Delete” removes it from the library.</p>
          <div className="flex items-start gap-2">
            <label htmlFor={`replace-${item.id}`} className={buttonVariants({ variant: "outline", size: "sm", className: "flex-1 cursor-pointer" })}>
              Replace file
            </label>
            <input
              id={`replace-${item.id}`}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="sr-only"
              disabled={pending}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file && file.size > MAX_IMAGE_BYTES) {
                  setStatus(null);
                  setError(TOO_BIG_MESSAGE);
                } else if (file) {
                  const form = await imageFormData(file);
                  run(() => replaceMediaAction(item.id, form));
                }
              }}
            />
            <div className="flex-1"><DeletePhoto id={item.id} onDeleted={() => setStatus("Deleted.")} /></div>
          </div>
        </>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {status ? (
        <p role="status" className="text-sm text-muted-foreground">
          {status}
        </p>
      ) : null}
    </li>
  );
}

export function MediaGrid({ items, canManage }: { items: MediaListItem[]; canManage: boolean }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">No photos in the library yet. Use “Upload a photo” above to add the first one.</p>;
  return (
    <ul aria-label="Media library" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => (
        <MediaCard key={item.id} item={item} canManage={canManage} />
      ))}
    </ul>
  );
}
