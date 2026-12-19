"use client";

import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { deleteMediaAction } from "@/app/admin/(panel)/cms/media/actions";

/**
 * Two-step delete: "Delete" first asks "are you sure?" in place, and only "Yes, delete" removes the photo.
 * A photo that is still used somewhere is refused, with a plain message saying where.
 */
export function DeletePhoto({ id, onDeleted, size = "sm" }: { id: string; onDeleted?: (id: string) => void; size?: "sm" | "xs" }) {
  const [asking, setAsking] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function remove() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await deleteMediaAction(id);
        if (result.ok) onDeleted?.(id);
        else {
          setError(result.error);
          setAsking(false);
        }
      } catch {
        setError("Something went wrong. Please try again.");
        setAsking(false);
      }
    });
  }

  if (asking) {
    return (
      <div role="alertdialog" aria-label="Confirm delete" className="grid gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-2 text-xs">
        <p>Delete this photo for good? It leaves the library and cannot be brought back.</p>
        <div className="flex gap-2">
          <Button type="button" variant="destructive" size={size} disabled={pending} onClick={remove}>
            {pending ? "Deleting…" : "Yes, delete"}
          </Button>
          <Button type="button" variant="outline" size={size} disabled={pending} onClick={() => setAsking(false)}>
            Keep it
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="grid gap-1">
      <Button type="button" variant="destructive" size={size} onClick={() => setAsking(true)}>
        Delete
      </Button>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
