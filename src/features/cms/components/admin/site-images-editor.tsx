"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { FormMessage } from "@/shared/ui/form-message";
import { setSiteImageAction } from "@/app/admin/(panel)/site-images/actions";
import { IMAGE_GROUPS, IMAGE_SLOTS, type ImageSlot } from "@/features/website/lib/site-images";
import { MediaPicker, type MediaOption } from "./media-picker";

type Note = { error: string | null; message: string | null };

function SlotCard({ slot, media, chosenId, onChosen, onDeleted }: { slot: ImageSlot; media: MediaOption[]; chosenId: string | null; onChosen: (id: string | null) => void; onDeleted: (id: string) => void }) {
  const [pending, startTransition] = useTransition();
  const [note, setNote] = useState<Note>({ error: null, message: null });
  const chosen = chosenId ? media.find((m) => m.id === chosenId) : undefined;
  const custom = Boolean(chosen);
  const shown = chosen ? { src: chosen.url, alt: chosen.alt || slot.fallback.alt } : slot.fallback;

  function save(id: string | null) {
    setNote({ error: null, message: null });
    startTransition(async () => {
      const result = await setSiteImageAction(slot.key, id);
      if (result.ok) {
        onChosen(id);
        setNote({ error: null, message: result.message ?? "Saved." });
      } else {
        setNote({ error: result.error, message: null });
      }
    });
  }

  return (
    <li className="grid gap-3 rounded-xl border p-3">
      <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-muted">
        <Image src={shown.src} alt={shown.alt} fill sizes="(min-width: 1024px) 360px, (min-width: 640px) 45vw, 100vw" className="object-cover" />
        <span className="absolute top-2 left-2 rounded-full bg-background/90 px-2 py-0.5 text-xs font-medium">{custom ? "Your photo" : "Original photo"}</span>
      </div>
      <div>
        <h3 className="text-sm font-medium">{slot.label}</h3>
        <p className="text-xs text-muted-foreground">{slot.hint}</p>
      </div>
      <MediaPicker label={`Replace ${slot.label}`} media={media} value={chosenId ? [chosenId] : []} onChange={(ids) => ids[0] && save(ids[0])} bare canDelete onDeleted={onDeleted} />
      {custom ? (
        <div>
          <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => save(null)}>
            Use the original photo
          </Button>
        </div>
      ) : null}
      {pending ? <p className="text-xs text-muted-foreground">Saving…</p> : null}
      <FormMessage error={note.error} message={note.message} />
    </li>
  );
}

/** Replace the photos on the home page. Each change is saved and goes live at once. */
export function SiteImagesEditor({ media: initialMedia, chosen: initial }: { media: MediaOption[]; chosen: Record<string, string> }) {
  const [chosen, setChosen] = useState(initial);
  const [media, setMedia] = useState(initialMedia);
  return (
    <div className="grid gap-10">
      {IMAGE_GROUPS.map((group) => (
        <section key={group} aria-labelledby={`group-${group}`} className="grid gap-4">
          <h2 id={`group-${group}`} className="text-lg font-semibold">{group}</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {IMAGE_SLOTS.filter((s) => s.group === group).map((slot) => (
              <SlotCard
                key={slot.key}
                slot={slot}
                media={media}
                onDeleted={(id) => setMedia((m) => m.filter((x) => x.id !== id))}
                chosenId={chosen[slot.key] ?? null}
                onChosen={(id) => setChosen((c) => { const next = { ...c }; if (id) next[slot.key] = id; else delete next[slot.key]; return next; })}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
