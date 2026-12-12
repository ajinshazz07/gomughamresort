"use client";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/auth/form-field";
import { FormMessage } from "@/components/auth/form-message";
import { useActionForm } from "@/components/auth/use-action-form";
import { forgotPasswordSchema } from "@/lib/validation/auth";
import { forgotPasswordAction } from "./actions";

export function ForgotPasswordForm() {
  const { form, onSubmit, pending, error, message } = useActionForm(forgotPasswordSchema, { email: "" }, forgotPasswordAction);
  const { errors } = form.formState;

  return (
    <form onSubmit={onSubmit} method="post" className="grid gap-4" noValidate>
      <FormMessage error={error} message={message} />
      <FormField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...form.register("email")} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}
