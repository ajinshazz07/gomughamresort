"use client";

import { useEffect, useMemo } from "react";
import { sendEnquiryAction } from "@/features/contact/actions";
import { useActionForm } from "@/shared/hooks/use-action-form";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { FormMessage } from "@/shared/ui/form-message";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { occasionPage, type OccasionField, type OccasionPage } from "./content";
import { occasionSchema, toEnquiry, type OccasionValues } from "./enquiry";

const emptyValues = (fields: OccasionField[]): OccasionValues => Object.fromEntries([...fields.map((f) => [f.key, ""]), ["website", ""]]);

/** The enquiry form of one occasion page. It saves to the same enquiries as the contact form. */
export function OccasionForm({ slug }: { slug: string }) {
  const page = occasionPage(slug) as OccasionPage;
  const { schema, empty } = useMemo(() => ({ schema: occasionSchema(page.fields), empty: emptyValues(page.fields) }), [page]);
  const { form, onSubmit, pending, error, message } = useActionForm(schema, empty, (values) => sendEnquiryAction(toEnquiry(page, values)));
  const { errors } = form.formState;
  useEffect(() => {
    if (message) form.reset(empty);
  }, [message, form, empty]);

  return (
    <form onSubmit={onSubmit} noValidate aria-label={`${page.title} enquiry`} className="grid gap-4 sm:grid-cols-2">
      {page.fields.map((f) => {
        const id = `occasion-${f.key}`;
        const problem = errors[f.key]?.message as string | undefined;
        if (f.type !== "select" && f.type !== "textarea") {
          return <FormField key={f.key} id={id} label={f.label} type={f.type} required={f.required} {...(f.type === "number" ? { min: 1, inputMode: "numeric" as const } : {})} {...form.register(f.key)} error={problem} />;
        }
        const described = { id, required: f.required, "aria-invalid": problem ? true : undefined, "aria-describedby": problem ? `${id}-error` : undefined };
        return (
          <div key={f.key} className={`grid content-start gap-2 ${f.type === "textarea" ? "sm:col-span-2" : ""}`}>
            <Label htmlFor={id}>
              <span>{f.label}{f.required ? <span aria-hidden="true" className="ml-0.5 text-destructive">*</span> : null}</span>
            </Label>
            {f.type === "textarea" ? (
              <Textarea rows={4} maxLength={1000} {...described} {...form.register(f.key)} />
            ) : (
              <select className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm" {...described} {...form.register(f.key)}>
                <option value="">Choose…</option>
                {f.options?.map((o) => <option key={o}>{o}</option>)}
              </select>
            )}
            {problem ? <p id={`${id}-error`} className="text-sm text-destructive">{problem}</p> : null}
          </div>
        );
      })}
      {/* Honeypot: hidden from people and screen readers; bots fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>Website<input type="text" tabIndex={-1} autoComplete="off" {...form.register("website")} /></label>
      </div>
      <FormMessage error={error} message={message} />
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>{pending ? "Sending…" : page.submit}</Button>
      </div>
    </form>
  );
}
