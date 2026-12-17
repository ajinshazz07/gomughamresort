"use client";

import { useId, useState, useTransition } from "react";
import { FormMessage } from "@/components/auth/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createConnectionAction } from "@/app/admin/(panel)/ota/actions";
import type { ActionResult } from "@/lib/validation/auth";

/** Adds a channel manager connection (ota.manage). The secret field is the NAME of a server environment variable. */
export function ConnectionForm() {
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [values, setValues] = useState({ name: "", provider: "", propertyId: "", secretName: "" });
  const [result, setResult] = useState<ActionResult | null>(null);
  const set = (key: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [key]: e.target.value }));

  return (
    <form
      aria-label="Add connection"
      className="grid max-w-md gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const r = await createConnectionAction(values);
          if (r.ok) setValues({ name: "", provider: "", propertyId: "", secretName: "" });
          setResult(r);
        });
      }}
    >
      <h3 className="font-medium">Add a connection</h3>
      <FormMessage error={result && !result.ok ? result.error : null} message={result?.ok ? result.message : null} />
      <Label htmlFor={`${id}-name`}>Name</Label>
      <Input id={`${id}-name`} value={values.name} onChange={set("name")} maxLength={80} autoComplete="off" />
      <Label htmlFor={`${id}-provider`}>Provider</Label>
      <Input id={`${id}-provider`} value={values.provider} onChange={set("provider")} maxLength={31} autoComplete="off" placeholder="fake" />
      <Label htmlFor={`${id}-property`}>Property ID</Label>
      <Input id={`${id}-property`} value={values.propertyId} onChange={set("propertyId")} maxLength={100} autoComplete="off" />
      <Label htmlFor={`${id}-secret`}>Secret name</Label>
      <Input id={`${id}-secret`} value={values.secretName} onChange={set("secretName")} maxLength={64} autoComplete="off" spellCheck={false} aria-describedby={`${id}-secret-hint`} placeholder="OTA_EXAMPLE_SECRET" />
      <p id={`${id}-secret-hint`} className="text-sm text-muted-foreground">
        The name of a server environment variable, for example OTA_STAAH_SECRET. Never type the secret itself here.
      </p>
      <Button type="submit" disabled={pending} className="justify-self-start">{pending ? "Adding…" : "Add connection"}</Button>
    </form>
  );
}
