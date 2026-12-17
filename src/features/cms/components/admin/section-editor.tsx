"use client";

import { useId, useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { SECTION_LABELS, sectionSchemas, type SectionType } from "@/features/cms/schemas/sections";
import { deleteSectionAction, moveSectionAction, updateSectionAction } from "@/app/admin/(panel)/cms/actions";
import { MediaPicker, type MediaOption } from "./media-picker";
import { useReportUnsaved } from "./unsaved-context";

type Content = Record<string, unknown>;
type FaqItem = { question: string; answer: string };
type Errors = Record<string, string>;

function TextInput(props: {
  label: string;
  name: string;
  content: Content;
  set: (name: string, value: unknown) => void;
  errors: Errors;
  multiline?: boolean;
  maxLength?: number;
  hint?: string;
}) {
  const id = useId();
  const value = typeof props.content[props.name] === "string" ? (props.content[props.name] as string) : "";
  const error = props.errors[props.name];
  const common = {
    id,
    value,
    maxLength: props.maxLength,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
  };
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{props.label}</Label>
      {props.multiline ? (
        <Textarea {...common} rows={5} onChange={(e) => props.set(props.name, e.target.value)} />
      ) : (
        <Input {...common} onChange={(e) => props.set(props.name, e.target.value)} />
      )}
      {props.hint ? <p className="text-xs text-muted-foreground">{props.hint}</p> : null}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : typeof v === "string" && v ? [v] : []);

export type RoomTypeChoice = { id: string; name: string; active: boolean };

function Fields({ type, content, set, errors, media, roomTypes }: { type: SectionType; content: Content; set: (n: string, v: unknown) => void; errors: Errors; media: MediaOption[]; roomTypes: RoomTypeChoice[] }) {
  const field = { content, set, errors };
  const linkHint = "A page path like /contact, or an https://, mailto: or tel: link.";
  switch (type) {
    case "hero":
      return (
        <>
          <TextInput label="Heading" name="heading" maxLength={120} {...field} />
          <TextInput label="Supporting text" name="subheading" maxLength={240} {...field} />
          {content.animation === "zoom" ? <TextInput label="Small line (capital letters)" name="eyebrow" maxLength={120} {...field} /> : null}
          <MediaPicker label="Background image" media={media} value={ids(content.imageId)} onChange={(v) => set("imageId", v[0] ?? "")} />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Fade over the photo" value={String(content.fadeStrength ?? "medium")} onChange={(v) => set("fadeStrength", v)} options={[["light", "Light"], ["medium", "Medium"], ["strong", "Strong"]]} />
            <SelectField label="Fade direction" value={String(content.fadeDirection ?? "left")} onChange={(v) => set("fadeDirection", v)} options={[["left", "From the left"], ["bottom", "From the bottom"]]} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4"
              checked={content.animation === "waves"}
              onChange={(e) => set("animation", e.target.checked ? "waves" : "none")}
            />
            Animated sea over the photo
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4"
              checked={content.animation === "zoom"}
              onChange={(e) => set("animation", e.target.checked ? "zoom" : "none")}
            />
            Full-screen hero with slow zoom and booking bar
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput label="Button text" name="ctaLabel" maxLength={40} {...field} />
            <TextInput label="Button link" name="ctaHref" hint={linkHint} {...field} />
          </div>
        </>
      );
    case "text":
      return (
        <>
          <TextInput label="Heading" name="heading" maxLength={120} {...field} />
          <TextInput label="Text" name="body" multiline maxLength={5000} hint="Plain text. Leave a blank line between paragraphs." {...field} />
        </>
      );
    case "image":
      return (
        <>
          <MediaPicker label="Image" media={media} value={ids(content.imageId)} onChange={(v) => set("imageId", v[0] ?? "")} />
          {errors.imageId ? <p className="text-sm text-destructive">{errors.imageId}</p> : null}
          <TextInput label="Caption" name="caption" maxLength={200} {...field} />
        </>
      );
    case "gallery":
      return (
        <>
          <TextInput label="Heading" name="heading" maxLength={120} {...field} />
          <MediaPicker label="Images" multiple media={media} value={ids(content.imageIds)} onChange={(v) => set("imageIds", v)} />
          {errors.imageIds ? <p className="text-sm text-destructive">{errors.imageIds}</p> : null}
        </>
      );
    case "faq": {
      const items = (Array.isArray(content.items) ? content.items : []) as FaqItem[];
      const setItem = (i: number, key: keyof FaqItem, value: string) =>
        set("items", items.map((item, j) => (j === i ? { ...item, [key]: value } : item)));
      return (
        <>
          <TextInput label="Heading" name="heading" maxLength={120} {...field} />
          <ol className="grid gap-4">
            {items.map((item, i) => (
              <li key={i} className="grid gap-2 rounded-lg border p-3">
                <Label htmlFor={`${type}-q-${i}`}>Question {i + 1}</Label>
                <Input id={`${type}-q-${i}`} value={item.question ?? ""} maxLength={200} onChange={(e) => setItem(i, "question", e.target.value)} />
                <Label htmlFor={`${type}-a-${i}`}>Answer {i + 1}</Label>
                <Textarea id={`${type}-a-${i}`} value={item.answer ?? ""} maxLength={2000} rows={3} onChange={(e) => setItem(i, "answer", e.target.value)} />
                {errors[`items.${i}.question`] || errors[`items.${i}.answer`] ? (
                  <p className="text-sm text-destructive">{errors[`items.${i}.question`] ?? errors[`items.${i}.answer`]}</p>
                ) : null}
                <Button type="button" variant="ghost" size="sm" className="justify-self-start" onClick={() => set("items", items.filter((_, j) => j !== i))}>
                  Remove question {i + 1}
                </Button>
              </li>
            ))}
          </ol>
          {errors.items ? <p className="text-sm text-destructive">{errors.items}</p> : null}
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => set("items", [...items, { question: "", answer: "" }])}>
            Add question
          </Button>
        </>
      );
    }
    case "cta":
      return (
        <>
          <TextInput label="Heading" name="heading" maxLength={120} {...field} />
          <TextInput label="Text" name="body" multiline maxLength={500} {...field} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput label="Button text" name="buttonLabel" maxLength={40} {...field} />
            <TextInput label="Button link" name="buttonHref" hint={linkHint} {...field} />
          </div>
        </>
      );
    case "facilities":
      return (
        <>
          <TextInput label="Heading" name="heading" maxLength={120} {...field} />
          <p className="text-sm text-muted-foreground">Shows the published facilities from the Facilities tab, in their order.</p>
        </>
      );
    case "room_cards": {
      const chosen = ids(content.roomTypeIds);
      return (
        <>
          <TextInput label="Heading" name="heading" maxLength={120} {...field} />
          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">Room types to show</legend>
            {roomTypes.length ? (
              roomTypes.map((t) => (
                <label key={t.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={chosen.includes(t.id)}
                    onChange={(e) => set("roomTypeIds", e.target.checked ? [...chosen, t.id] : chosen.filter((x) => x !== t.id))}
                  />
                  {t.name}
                  {t.active ? null : <span className="text-xs text-muted-foreground">(hidden on the site)</span>}
                </label>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">No room types yet.</p>
            )}
            <p className="text-xs text-muted-foreground">Leave all unticked to show every active room type. Hidden room types are never shown.</p>
            {errors.roomTypeIds ? <p className="text-sm text-destructive">{errors.roomTypeIds}</p> : null}
          </fieldset>
        </>
      );
    }
  }
}

export function SectionEditor(props: {
  id: string;
  type: SectionType;
  position: number;
  total: number;
  initialContent: Content;
  media: MediaOption[];
  roomTypes: RoomTypeChoice[];
  canEdit: boolean;
}) {
  const [content, setContent] = useState<Content>(props.initialContent);
  const [saved, setSaved] = useState<Content>(props.initialContent);
  const dirty = JSON.stringify(content) !== JSON.stringify(saved);
  useReportUnsaved(props.id, props.position, dirty);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const headingId = useId();

  function set(name: string, value: unknown) {
    setContent((c) => ({ ...c, [name]: value }));
    setStatus(null);
  }

  function run(action: () => Promise<{ ok: boolean; error?: string; message?: string }>) {
    setFormError(null);
    setStatus(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) setStatus(result.message ?? null);
        else setFormError(result.error ?? "Something went wrong.");
      } catch {
        setFormError("Something went wrong. Please try again.");
      }
    });
  }

  function save() {
    const parsed = sectionSchemas[props.type].safeParse(content);
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".") || "_";
        next[key] ??= issue.message;
      }
      setErrors(next);
      setFormError("Fix the highlighted fields, then save again.");
      return;
    }
    setErrors({});
    const submitted = content;
    run(async () => {
      const result = await updateSectionAction(props.id, submitted);
      if (result.ok) setSaved(submitted);
      return result;
    });
  }

  const label = SECTION_LABELS[props.type];
  return (
    <section aria-labelledby={headingId} className="grid gap-4 rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={headingId} className="font-semibold">
          Section {props.position}: {label}
        </h3>
        {dirty ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">Unsaved changes</span> : null}
        {props.canEdit ? (
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" disabled={pending || props.position === 1} onClick={() => run(() => moveSectionAction(props.id, "up"))}>
              Move up
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={pending || props.position === props.total} onClick={() => run(() => moveSectionAction(props.id, "down"))}>
              Move down
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={pending}
              onClick={() => {
                if (confirm(`Delete section ${props.position} (${label})?`)) run(() => deleteSectionAction(props.id));
              }}
            >
              Delete section
            </Button>
          </div>
        ) : null}
      </div>
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <fieldset disabled={!props.canEdit} className="grid gap-4">
          <Fields type={props.type} content={content} set={set} errors={errors} media={props.media} roomTypes={props.roomTypes} />
        </fieldset>
        {errors._ ? <p className="text-sm text-destructive">{errors._}</p> : null}
        {formError ? (
          <p role="alert" className="text-sm text-destructive">
            {formError}
          </p>
        ) : null}
        {status ? (
          <p role="status" className="text-sm text-muted-foreground">
            {status}
          </p>
        ) : null}
        {props.canEdit ? (
          <Button type="submit" size="sm" disabled={pending} className="justify-self-start">
            {pending ? "Saving…" : "Save section"}
          </Button>
        ) : null}
      </form>
    </section>
  );
}

function SelectField({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      {label}
      <select className="h-9 rounded-md border bg-background px-2 text-sm font-normal" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}
