"use client";

import { Controller } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/auth/form-field";
import { FormMessage } from "@/components/auth/form-message";
import { useActionForm } from "@/components/auth/use-action-form";
import { pageMetaSchema, type PageMetaInput } from "@/lib/cms/page-meta";
import { updatePageMetaAction } from "@/app/admin/(panel)/cms/actions";
import { MediaPicker, type MediaOption } from "./media-picker";

export function PageSettingsForm({
  pageId,
  defaults,
  media,
  canEdit,
}: {
  pageId: string;
  defaults: PageMetaInput;
  media: MediaOption[];
  canEdit: boolean;
}) {
  const { form, onSubmit, pending, error, message } = useActionForm(pageMetaSchema, defaults, (values) =>
    updatePageMetaAction(pageId, values),
  );
  const { errors } = form.formState;
  const seoTitle = form.watch("seoTitle") ?? "";
  const seoDescription = form.watch("seoDescription") ?? "";

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Page settings</h2>
      <fieldset disabled={!canEdit || pending} className="grid gap-4 sm:grid-cols-2">
        <FormField label="Title" {...form.register("title")} error={errors.title?.message} />
        <FormField label="Address" {...form.register("slug")} error={errors.slug?.message} />
        <div className="grid gap-1 sm:col-span-2">
          <FormField label="SEO title" {...form.register("seoTitle")} maxLength={70} error={errors.seoTitle?.message} />
          <p className="text-xs text-muted-foreground">{seoTitle.length}/70 · shown in search results and the browser tab (defaults to the title)</p>
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="seoDescription">Meta description</Label>
          <Textarea id="seoDescription" maxLength={160} rows={2} {...form.register("seoDescription")} aria-invalid={errors.seoDescription ? true : undefined} />
          <p className="text-xs text-muted-foreground">{seoDescription.length}/160</p>
          {errors.seoDescription ? <p className="text-sm text-destructive">{errors.seoDescription.message}</p> : null}
        </div>
        <FormField label="Canonical URL (optional)" placeholder="https://…" {...form.register("canonicalUrl")} error={errors.canonicalUrl?.message} />
        <FormField label="Menu position" type="number" min={0} max={99} {...form.register("navOrder")} error={errors.navOrder?.message} />
        <div className="sm:col-span-2">
          <Controller
            control={form.control}
            name="ogImageId"
            render={({ field }) => (
              <MediaPicker
                label="Social sharing image"
                media={media}
                value={field.value ? [field.value] : []}
                onChange={(ids) => field.onChange(ids[0] ?? "")}
              />
            )}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...form.register("showInNav")} className="size-4" />
          Show in the site menu
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...form.register("noIndex")} className="size-4" />
          Hide from search engines
        </label>
      </fieldset>
      <FormMessage error={error} message={message} />
      {canEdit ? (
        <Button type="submit" disabled={pending} className="justify-self-start">
          {pending ? "Saving…" : "Save page settings"}
        </Button>
      ) : null}
    </form>
  );
}
