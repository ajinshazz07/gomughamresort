"use client";

import { useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type FieldValues, type Path, type DefaultValues } from "react-hook-form";
import type { z } from "zod";
import type { ActionResult } from "@/features/auth/schemas/auth";

/** React Hook Form + Zod on the client, then a server action that validates again. */
export function useActionForm<TSchema extends z.ZodType<FieldValues, FieldValues>>(
  schema: TSchema,
  defaultValues: DefaultValues<z.input<TSchema>>,
  action: (values: z.output<TSchema>) => Promise<ActionResult>,
) {
  const form = useForm<z.input<TSchema>, unknown, z.output<TSchema>>({
    resolver: zodResolver(schema),
    defaultValues,
  });
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const onSubmit = form.handleSubmit((values) => {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await action(values);
      if (result.ok) {
        setMessage(result.message ?? null);
        return;
      }
      setError(result.error);
      for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
        if (messages?.[0]) form.setError(field as Path<z.input<TSchema>>, { message: messages[0] });
      }
    });
  });

  return { form, onSubmit, pending, error, message };
}
