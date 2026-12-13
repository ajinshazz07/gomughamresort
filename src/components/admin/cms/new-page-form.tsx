"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/auth/form-field";
import { FormMessage } from "@/components/auth/form-message";
import { useActionForm } from "@/components/auth/use-action-form";
import { newPageSchema, slugify } from "@/lib/cms/page-meta";
import { createPageAction } from "@/app/admin/(panel)/cms/actions";

export function NewPageForm() {
  const { form, onSubmit, pending, error } = useActionForm(newPageSchema, { title: "", slug: "" }, createPageAction);
  const [slugEdited, setSlugEdited] = useState(false);
  const { errors } = form.formState;
  const title = form.register("title", {
    onChange: (e) => {
      if (!slugEdited) form.setValue("slug", slugify(e.target.value));
    },
  });
  const slug = form.register("slug", { onChange: () => setSlugEdited(true) });

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-lg gap-4">
      <FormMessage error={errors.slug ? null : error} />
      <FormField label="Title" {...title} error={errors.title?.message} />
      <FormField label="Address" {...slug} error={errors.slug?.message} aria-describedby="slug-help" />
      <p id="slug-help" className="-mt-2 text-xs text-muted-foreground">
        The page will be at /address. Use “home” for the home page.
      </p>
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Creating…" : "Create page"}
      </Button>
    </form>
  );
}
