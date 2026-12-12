"use client";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/auth/form-field";
import { FormMessage } from "@/components/auth/form-message";
import { useActionForm } from "@/components/auth/use-action-form";
import { loginSchema } from "@/lib/validation/auth";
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
