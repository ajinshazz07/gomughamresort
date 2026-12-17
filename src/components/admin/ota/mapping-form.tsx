"use client";

import { useId, useState, useTransition } from "react";
import { FormMessage } from "@/components/auth/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createMappingAction } from "@/app/admin/(panel)/ota/actions";
import type { ActionResult } from "@/lib/validation/auth";

const selectClass = "h-8 rounded-lg border border-input bg-transparent px-2 text-sm";

/** Maps a rate plan (and so its room type) to the channel manager's room and rate IDs (ota.manage). */
export function MappingForm({ connections, ratePlans }: { connections: { id: string; name: string }[]; ratePlans: { id: string; label: string }[] }) {
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [values, setValues] = useState({ connectionId: "", ratePlanId: "", externalRoomId: "", externalRateId: "" });
  const [result, setResult] = useState<ActionResult | null>(null);

  return (
    <form
      aria-label="Add mapping"
      className="grid max-w-md gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => setResult(await createMappingAction(values)));
      }}
    >
      <h3 className="font-medium">Add a mapping</h3>
      <FormMessage error={result && !result.ok ? result.error : null} message={result?.ok ? result.message : null} />
      <Label htmlFor={`${id}-conn`}>Connection</Label>
      <select id={`${id}-conn`} className={selectClass} value={values.connectionId} onChange={(e) => setValues((v) => ({ ...v, connectionId: e.target.value }))}>
        <option value="">Choose…</option>
        {connections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <Label htmlFor={`${id}-plan`}>Rate plan</Label>
      <select id={`${id}-plan`} className={selectClass} value={values.ratePlanId} onChange={(e) => setValues((v) => ({ ...v, ratePlanId: e.target.value }))}>
        <option value="">Choose…</option>
        {ratePlans.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
      <Label htmlFor={`${id}-room`}>External room ID</Label>
      <Input id={`${id}-room`} value={values.externalRoomId} maxLength={100} autoComplete="off" onChange={(e) => setValues((v) => ({ ...v, externalRoomId: e.target.value }))} />
      <Label htmlFor={`${id}-rate`}>External rate ID</Label>
      <Input id={`${id}-rate`} value={values.externalRateId} maxLength={100} autoComplete="off" onChange={(e) => setValues((v) => ({ ...v, externalRateId: e.target.value }))} />
      <Button type="submit" disabled={pending} className="justify-self-start">{pending ? "Adding…" : "Add mapping"}</Button>
    </form>
  );
}
