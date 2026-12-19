"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { FormMessage } from "@/shared/ui/form-message";
import { uploadMediaAction } from "@/app/admin/(panel)/cms/media/actions";
import { imageFormData } from "./image-dimensions";
import { MAX_IMAGE_BYTES, TOO_BIG_MESSAGE } from "./upload-limits";


export function MediaUpload() {
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get("file");
    setError(null);
    setMessage(null);
    if (!(file instanceof File) || file.size === 0) return setError("Choose an image to upload.");
    if (file.size > MAX_IMAGE_BYTES) return setError(TOO_BIG_MESSAGE);
    startTransition(async () => {
      try {
        const result = await uploadMediaAction(await imageFormData(file, { altText: String(data.get("altText") ?? "") }));
        if (result.ok) {
          formRef.current?.reset();
          setMessage(result.message ?? null);
        } else {
          setError(result.error);
        }
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="grid gap-4 rounded-xl border p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <div className="sm:col-span-3">
        <h2 className="text-base font-semibold">Upload a photo</h2>
        <ol className="mt-1 list-decimal pl-5 text-xs text-muted-foreground">
          <li>Choose a photo from this computer or phone.</li>
          <li>Describe it in a few words (optional, but it helps visitors and search engines).</li>
          <li>Press Upload. It then appears in the library below, ready to use on Site images, Rooms and pages.</li>
        </ol>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="media-file">Image file</Label>
        <Input id="media-file" name="file" type="file" accept="image/jpeg,image/png,image/webp,image/avif" required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="media-alt">Alt text</Label>
        <Input id="media-alt" name="altText" maxLength={250} placeholder="Describe the photo, e.g. Pool at sunset" />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Uploading…" : "Upload"}
      </Button>
      <p className="text-xs text-muted-foreground sm:col-span-3">JPEG, PNG, WebP or AVIF, up to 5 MB. Photos from an iPhone in HEIC format are not accepted: pick “Most Compatible” in the camera settings, or export as JPEG first.</p>
      <div className="sm:col-span-3">
        <FormMessage error={error} message={message} />
      </div>
    </form>
  );
}
