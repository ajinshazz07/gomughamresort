"use client";

import { useState, useTransition } from "react";
import { FormMessage } from "@/shared/ui/form-message";
import { Button } from "@/shared/ui/button";
import { deleteMappingAction } from "@/app/admin/(panel)/ota/actions";
import type { ActionResult } from "@/features/auth/schemas/auth";
import type { MappingView } from "@/features/ota/services/staff-ota.service";

export function MappingsTable({ mappings, canManage }: { mappings: MappingView[]; canManage: boolean }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);

  return (
    <div className="grid gap-3">
      <FormMessage error={result && !result.ok ? result.error : null} message={result?.ok ? result.message : null} />
      {mappings.length === 0 ? (
        <p className="text-sm text-muted-foreground">No mappings yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table aria-label="Mappings" className="w-full min-w-[40rem] text-left text-sm">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-2 pr-3 font-medium">Connection</th>
                <th className="py-2 pr-3 font-medium">Room type</th>
                <th className="py-2 pr-3 font-medium">Rate plan</th>
                <th className="py-2 pr-3 font-medium">External room</th>
                <th className="py-2 pr-3 font-medium">External rate</th>
                <th className="py-2 font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {mappings.map((m) => (
                <tr key={m.id} className="border-t align-top">
                  <td className="py-2 pr-3">{m.connectionName}</td>
                  <td className="py-2 pr-3">{m.roomTypeName}</td>
                  <td className="py-2 pr-3">{m.ratePlanName}</td>
                  <td className="py-2 pr-3">{m.externalRoomId}</td>
                  <td className="py-2 pr-3">{m.externalRateId}</td>
                  <td className="py-2">
                    {canManage ? (
                      <Button type="button" size="sm" variant="destructive" disabled={pending} onClick={() => startTransition(async () => setResult(await deleteMappingAction(m.id)))}>
                        Remove
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
