"use client";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/auth/form-field";
import { FormMessage } from "@/components/auth/form-message";
import { useActionForm } from "@/components/auth/use-action-form";
import { resetPasswordSchema } from "@/lib/validation/auth";
import { resetPasswordAction } from "./actions";

export function ResetPasswordForm() {
  const { form, onSubmit, pending, error } = useActionForm(
    resetPasswordSchema,
    { password: "", confirmPassword: "" },
    resetPasswordAction,
  );
  const { errors } = form.formState;

  return (
    <form onSubmit={onSubmit} method="post" className="grid gap-4" noValidate>
      <FormMessage error={error} />
      <FormField
        label="New password"
        type="password"
        autoComplete="new-password"
        error={errors.password?.message}
        {...form.register("password")}
      />
      <FormField
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        error={errors.confirmPassword?.message}
        {...form.register("confirmPassword")}
      />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Saving…" : "Set new password"}
      </Button>
    </form>
  );
}
