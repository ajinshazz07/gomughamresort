"use client";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/auth/form-field";
import { FormMessage } from "@/components/auth/form-message";
import { useActionForm } from "@/components/auth/use-action-form";
import { registerSchema } from "@/lib/validation/auth";
import { registerAction } from "./actions";

export function RegisterForm() {
  const { form, onSubmit, pending, error, message } = useActionForm(
    registerSchema,
    { fullName: "", email: "", phone: "", password: "", confirmPassword: "" },
    registerAction,
  );
  const { errors } = form.formState;

  return (
    <form onSubmit={onSubmit} method="post" className="grid gap-4" noValidate>
      <FormMessage error={error} message={message} />
      <FormField label="Full name" autoComplete="name" error={errors.fullName?.message} {...form.register("fullName")} />
      <FormField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...form.register("email")} />
      <FormField label="Phone (optional)" type="tel" autoComplete="tel" error={errors.phone?.message} {...form.register("phone")} />
      <FormField
        label="Password"
        type="password"
        autoComplete="new-password"
        error={errors.password?.message}
        {...form.register("password")}
      />
      <FormField
        label="Confirm password"
        type="password"
        autoComplete="new-password"
        error={errors.confirmPassword?.message}
        {...form.register("confirmPassword")}
      />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
