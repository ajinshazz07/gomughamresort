"use client";

import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import type { FacilityIcon } from "@/features/cms/lib/facility-icons";
import { FacilityGlyph } from "@/features/cms/components/website/facility-glyph";
import {
  createFacilityAction,
  deleteFacilityAction,
  moveFacilityAction,
  setFacilityPublishedAction,
  updateFacilityAction,
} from "@/app/admin/(panel)/cms/facilities/actions";
import type { AdminFacility } from "@/features/cms/services/facilities.service";
import type { MediaOption } from "./media-picker";
import { FacilityForm } from "./facility-form";

function FacilityItem({ f, index, total, media, canEdit, canPublish }: { f: AdminFacility; index: number; total: number; media: MediaOption[]; canEdit: boolean; canPublish: boolean }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    startTransition(async () => {
      setError(null);
      try {
        const r = await fn();
        if (!r.ok) setError(r.error ?? "Something went wrong.");
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });

  return (
    <li className="grid gap-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-start gap-3">
        <FacilityGlyph name={f.icon} className="mt-0.5 size-5 text-primary" />
        <div className="mr-auto grid gap-1">
          <h3 className="font-medium">{f.name}</h3>
          {f.description ? <p className="text-sm text-muted-foreground">{f.description}</p> : null}
          <p className="text-xs">{f.isPublished ? "Shown on site" : "Hidden"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canPublish ? (
            <Button type="button" size="sm" variant={f.isPublished ? "outline" : "default"} disabled={pending} onClick={() => run(() => setFacilityPublishedAction(f.id, !f.isPublished))}>
              {f.isPublished ? "Unpublish" : "Publish"}
            </Button>
          ) : null}
          {canEdit ? (
            <>
              <Button type="button" size="sm" variant="outline" disabled={pending || index === 0} onClick={() => run(() => moveFacilityAction(f.id, "up"))}>
                Move up
              </Button>
              <Button type="button" size="sm" variant="outline" disabled={pending || index === total - 1} onClick={() => run(() => moveFacilityAction(f.id, "down"))}>
                Move down
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setEditing((e) => !e)} aria-expanded={editing}>
                Edit
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={pending}
                onClick={() => {
                  if (confirm(`Delete “${f.name}”?`)) run(() => deleteFacilityAction(f.id));
                }}
              >
                Delete
              </Button>
            </>
          ) : null}
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {editing ? (
        <FacilityForm
          defaults={{ name: f.name, description: f.description, icon: f.icon as FacilityIcon, imageId: f.imageId ?? "" }}
          media={media}
          submitLabel="Save facility"
          onSave={(values) => updateFacilityAction(f.id, values)}
          onDone={() => setEditing(false)}
        />
      ) : null}
    </li>
  );
}

export function FacilityList({ facilities, media, canEdit, canPublish }: { facilities: AdminFacility[]; media: MediaOption[]; canEdit: boolean; canPublish: boolean }) {
  // Remounting the add form after a successful add clears it.
  const [addFormKey, setAddFormKey] = useState(0);
  return (
    <div className="grid gap-6">
      {canEdit ? (
        <div className="grid gap-3 rounded-xl border p-4">
          <h2 className="text-lg font-semibold">Add a facility</h2>
          <FacilityForm
            key={addFormKey}
            defaults={{ name: "", description: "", icon: "sparkles", imageId: "" }}
            media={media}
            submitLabel="Add facility"
            onSave={async (values) => {
              const result = await createFacilityAction(values);
              if (result.ok) setAddFormKey((k) => k + 1);
              return result;
            }}
          />
        </div>
      ) : null}
      {facilities.length ? (
        <ul aria-label="Facilities" className="grid gap-3">
          {facilities.map((f, i) => (
            <FacilityItem key={f.id} f={f} index={i} total={facilities.length} media={media} canEdit={canEdit} canPublish={canPublish} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No facilities yet.</p>
      )}
    </div>
  );
}
