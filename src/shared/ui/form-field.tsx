"use client";

import type { ComponentProps } from "react";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

type FormFieldProps = ComponentProps<"input"> & { label: string; error?: string };

export function FormField({ label, error, id, name, ...props }: FormFieldProps) {
  const fieldId = id ?? name;
  return (
    <div className="grid gap-2">
      <Label htmlFor={fieldId}>
        <span>
          {label}
          {/* The input's own `required` tells screen readers; the star is for the eye. */}
          {props.required ? <span aria-hidden="true" className="ml-0.5 text-destructive">*</span> : null}
        </span>
      </Label>
      <Input id={fieldId} name={name} aria-invalid={error ? true : undefined} aria-describedby={error ? `${fieldId}-error` : undefined} {...props} />
      {error ? (
        <p id={`${fieldId}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
