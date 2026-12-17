"use client";

import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { FormMessage } from "@/shared/ui/form-message";
import { useActionForm } from "@/shared/hooks/use-action-form";
import { loginSchema } from "@/features/auth/schemas/auth";
import { adminLoginAction } from "./actions";

export function AdminLoginForm() {
  const { form, onSubmit, pending, error } = useActionForm(loginSchema, { email: "", password: "" }, adminLoginAction);
  const { errors } = form.formState;

  return (
    <form onSubmit={onSubmit} method="post" className="grid gap-4" noValidate>
      <FormMessage error={error} />
      <FormField label="Email" type="email" autoComplete="username" error={errors.email?.message} {...form.register("email")} />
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
