"use client";

import { useState, useTransition } from "react";
import { FormMessage } from "@/shared/ui/form-message";
import { Button } from "@/shared/ui/button";
import { setConnectionStatusAction, syncNowAction } from "@/app/admin/(panel)/ota/actions";
import { resortDateTimeLabel } from "@/shared/lib/format";
import type { ActionResult } from "@/features/auth/schemas/auth";
import type { ConnectionView } from "@/features/ota/services/staff-ota.service";

export function ConnectionsTable({ connections, canManage, canSync }: { connections: ConnectionView[]; canManage: boolean; canSync: boolean }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const run = (work: () => Promise<ActionResult>) => startTransition(async () => setResult(await work()));

  return (
    <div className="grid gap-3">
      <FormMessage error={result && !result.ok ? result.error : null} message={result?.ok ? result.message : null} />
      {connections.length === 0 ? (
        <p className="text-sm text-muted-foreground">No connections yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table aria-label="Connections" className="w-full min-w-[40rem] text-left text-sm">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-2 pr-3 font-medium">Name</th>
                <th className="py-2 pr-3 font-medium">Provider</th>
                <th className="py-2 pr-3 font-medium">Property ID</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 pr-3 font-medium">Last sync</th>
                <th className="py-2 font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {connections.map((c) => (
                <tr key={c.id} className="border-t align-top">
                  <td className="py-2 pr-3 font-medium">{c.name}</td>
                  <td className="py-2 pr-3">{c.provider}</td>
                  <td className="py-2 pr-3">{c.propertyId}</td>
                  <td className="py-2 pr-3">{c.status === "active" ? "Active" : "Paused"}</td>
                  <td className="py-2 pr-3">{c.lastSyncAt ? resortDateTimeLabel(c.lastSyncAt) : "Never"}</td>
                  <td className="py-2">
                    <div className="flex flex-wrap gap-2">
                      {canSync && c.status === "active" ? (
                        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(() => syncNowAction(c.id))}>Sync now</Button>
                      ) : null}
                      {canManage ? (
                        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(() => setConnectionStatusAction(c.id, c.status === "active" ? "paused" : "active"))}>
                          {c.status === "active" ? "Pause" : "Resume"}
                        </Button>
                      ) : null}
                    </div>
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
