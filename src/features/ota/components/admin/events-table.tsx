"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { FormMessage } from "@/shared/ui/form-message";
import { Button } from "@/shared/ui/button";
import { retryAction } from "@/app/admin/(panel)/ota/actions";
import { resortDateTimeLabel } from "@/shared/lib/format";
import type { ActionResult } from "@/features/auth/schemas/auth";
import type { EventView } from "@/features/ota/services/staff-ota.service";

const STATUS_TEXT: Record<string, string> = { received: "Received", processed: "Processed", ignored: "Ignored", failed: "Failed" };

export function EventsTable({ events, canSync, emptyText }: { events: EventView[]; canSync: boolean; emptyText: string }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);

  return (
    <div className="grid gap-3">
      <FormMessage error={result && !result.ok ? result.error : null} message={result?.ok ? result.message : null} />
      {events.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <div className="overflow-x-auto">
          <table aria-label="Events" className="w-full min-w-[44rem] text-left text-sm">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-2 pr-3 font-medium">Received</th>
                <th className="py-2 pr-3 font-medium">Type</th>
                <th className="py-2 pr-3 font-medium">Reservation</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 pr-3 font-medium">Outcome</th>
                <th className="py-2 font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id} className="border-t align-top">
                  <td className="py-2 pr-3">{resortDateTimeLabel(e.receivedAt)}</td>
                  <td className="py-2 pr-3">{e.type}</td>
                  <td className="py-2 pr-3">
                    {e.reservation}
                    {e.bookingReference ? (
                      <Link href={`/admin/bookings/${e.bookingReference}`} className="block font-medium underline underline-offset-4">{e.bookingReference}</Link>
                    ) : null}
                  </td>
                  <td className="py-2 pr-3">{STATUS_TEXT[e.status] ?? e.status}</td>
                  <td className="py-2 pr-3">{e.outcome ?? "—"}</td>
                  <td className="py-2">
                    {canSync && e.status === "failed" ? (
                      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => startTransition(async () => setResult(await retryAction("event", e.id)))}>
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
