"use client";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/auth/form-field";
import { FormMessage } from "@/components/auth/form-message";
import { useActionForm } from "@/components/auth/use-action-form";
import { loginSchema } from "@/lib/validation/auth";
import { loginAction } from "./actions";

export function LoginForm() {
  // `next` is read at submit time so the form can live in the static shell (no Suspense swap).
  const { form, onSubmit, pending, error } = useActionForm(loginSchema, { email: "", password: "" }, (values) =>
    loginAction(values, new URLSearchParams(window.location.search).get("next")),
  );
  const { errors } = form.formState;

  return (
    <form onSubmit={onSubmit} method="post" className="grid gap-4" noValidate>
      <FormMessage error={error} />
      <FormField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...form.register("email")} />
      <FormField
        label="Password"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...form.register("password")}
      />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Logging in…" : "Log in"}
      </Button>
    </form>
  );
}
