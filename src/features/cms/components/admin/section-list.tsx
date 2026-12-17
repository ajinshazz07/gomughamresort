"use client";

import { useId, useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import { SECTION_LABELS, SECTION_TYPES, type SectionType } from "@/features/cms/schemas/sections";
import { addSectionAction } from "@/app/admin/(panel)/cms/actions";
import type { EditorSection } from "@/features/cms/services/pages.service";
import type { MediaOption } from "./media-picker";
import { SectionEditor, type RoomTypeChoice } from "./section-editor";

export function SectionList({ pageId, sections, media, roomTypes, canEdit }: { pageId: string; sections: EditorSection[]; media: MediaOption[]; roomTypes: RoomTypeChoice[]; canEdit: boolean }) {
  const [type, setType] = useState<SectionType>("hero");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const selectId = useId();

  return (
    <div className="grid gap-4">
      <h2 className="text-lg font-semibold">Sections</h2>
      {sections.length ? null : <p className="text-sm text-muted-foreground">This page has no sections yet.</p>}
      {sections.map((s, i) => (
        <SectionEditor key={s.id} id={s.id} type={s.type} position={i + 1} total={sections.length} initialContent={s.content} media={media} roomTypes={roomTypes} canEdit={canEdit} />
      ))}
      {canEdit ? (
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-dashed p-4">
          <div className="grid gap-2">
            <Label htmlFor={selectId}>Section type</Label>
            <select
              id={selectId}
              value={type}
              onChange={(e) => setType(e.target.value as SectionType)}
              className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
            >
              {SECTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {SECTION_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
          <Button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                setError(null);
                try {
                  const result = await addSectionAction(pageId, type);
                  if (!result.ok) setError(result.error);
                } catch {
                  setError("Something went wrong. Please try again.");
                }
              })
            }
          >
            Add section
          </Button>
          {error ? (
            <p role="alert" className="w-full text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
