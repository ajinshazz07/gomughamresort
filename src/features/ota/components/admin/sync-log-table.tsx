"use client";

import { useState, useTransition } from "react";
import { FormMessage } from "@/shared/ui/form-message";
import { Button } from "@/shared/ui/button";
import { retryAction } from "@/app/admin/(panel)/ota/actions";
import { stayDateLabel } from "@/shared/lib/format";
import type { ActionResult } from "@/features/auth/schemas/auth";
import type { SyncView } from "@/features/ota/services/staff-ota.service";

const STATUS_TEXT: Record<string, string> = { pending: "Waiting", sending: "Sending", sent: "Sent", failed: "Failed" };

export function SyncLogTable({ rows, canSync, emptyText }: { rows: SyncView[]; canSync: boolean; emptyText: string }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);

  return (
    <div className="grid gap-3">
      <FormMessage error={result && !result.ok ? result.error : null} message={result?.ok ? result.message : null} />
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <div className="overflow-x-auto">
          <table aria-label="Sync log" className="w-full min-w-[48rem] text-left text-sm">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-2 pr-3 font-medium">Action</th>
                <th className="py-2 pr-3 font-medium">Room type / plan</th>
                <th className="py-2 pr-3 font-medium">Dates</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 pr-3 font-medium">Retries</th>
                <th className="py-2 pr-3 font-medium">Response</th>
                <th className="py-2 font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="border-t align-top">
                  <td className="py-2 pr-3">{s.action === "availability" ? "Availability" : "Rates"}</td>
                  <td className="py-2 pr-3">
                    {s.roomTypeName}
                    {s.ratePlanName ? <span className="block text-muted-foreground">{s.ratePlanName}</span> : null}
                  </td>
                  <td className="py-2 pr-3">{stayDateLabel(s.dateFrom)} – {stayDateLabel(s.dateTo)}</td>
                  <td className="py-2 pr-3">{STATUS_TEXT[s.status] ?? s.status}</td>
                  <td className="py-2 pr-3">{s.retryCount}</td>
                  <td className="py-2 pr-3">{s.response ?? "—"}</td>
                  <td className="py-2">
                    {canSync && s.status === "failed" ? (
                      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => startTransition(async () => setResult(await retryAction("sync", s.id)))}>
                        Retry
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
