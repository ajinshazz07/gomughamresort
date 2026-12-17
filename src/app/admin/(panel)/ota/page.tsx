import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/shared/ui/button";
import { ConnectionForm } from "@/features/ota/components/admin/connection-form";
import { ConnectionsTable } from "@/features/ota/components/admin/connections-table";
import { EventsTable } from "@/features/ota/components/admin/events-table";
import { MappingForm } from "@/features/ota/components/admin/mapping-form";
import { MappingsTable } from "@/features/ota/components/admin/mappings-table";
import { SyncLogTable } from "@/features/ota/components/admin/sync-log-table";
import { stayDateLabel } from "@/shared/lib/format";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { cn } from "@/shared/lib/utils";
import { requirePagePermission } from "@/features/auth/services/session";
import {
  connectionOptions, listConnections, listEvents, listMappings, listOverbooked, listSyncLogs, otaAttentionCounts, ratePlanOptions,
} from "@/features/ota/services/staff-ota.service";

export const metadata: Metadata = { title: "OTA" };

const TABS = [
  { id: "connections", label: "Connections" },
  { id: "mappings", label: "Mappings" },
  { id: "events", label: "Events" },
  { id: "sync", label: "Sync log" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");

async function Ota({ searchParams }: { searchParams: PageProps<"/admin/ota">["searchParams"] }) {
  const user = await requirePagePermission("ota.view");
  const sp = await searchParams;
  const tab: TabId = TABS.some((t) => t.id === one(sp.tab)) ? (one(sp.tab) as TabId) : "connections";
  const attention = one(sp.view) === "attention";
  const canManage = hasPermission(user.permissions, "ota.manage");
  const canSync = hasPermission(user.permissions, "ota.sync");
  const counts = await otaAttentionCounts();

  const href = (t: TabId, view?: "attention") => `/admin/ota?${new URLSearchParams({ tab: t, ...(view ? { view } : {}) })}`;
  const pill = (active: boolean) => cn(buttonVariants({ variant: active ? "default" : "outline", size: "sm" }));

  return (
    <div className="grid gap-6">
      <h2 className="text-lg font-semibold">OTA channel manager</h2>
      <nav aria-label="OTA sections" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link key={t.id} href={href(t.id)} aria-current={tab === t.id && !attention ? "page" : undefined} className={pill(tab === t.id && !attention)}>
            {t.label}
          </Link>
        ))}
        <Link href={href(tab, "attention")} aria-current={attention ? "page" : undefined} className={pill(attention)}>
          Needs attention ({counts.total})
        </Link>
      </nav>

      {attention ? <OverbookedSection /> : null}

      {tab === "connections" && !attention ? (
        <>
          <ConnectionsTable connections={await listConnections()} canManage={canManage} canSync={canSync} />
          {canManage ? <ConnectionForm /> : null}
        </>
      ) : null}
      {tab === "mappings" && !attention ? (
        <>
          <MappingsTable mappings={await listMappings()} canManage={canManage} />
          {canManage ? <MappingForm connections={await connectionOptions()} ratePlans={await ratePlanOptions()} /> : null}
        </>
      ) : null}
      {tab === "events" ? (
        <EventsTable events={await listEvents({ attention })} canSync={canSync} emptyText={attention ? "No failed events." : "No events yet."} />
      ) : null}
      {tab === "sync" ? (
        <SyncLogTable rows={await listSyncLogs({ attention })} canSync={canSync} emptyText={attention ? "No failed syncs." : "No syncs yet."} />
      ) : null}
      {attention && (tab === "connections" || tab === "mappings") ? (
        <p className="text-sm text-muted-foreground">Choose Events or Sync log to see failed items.</p>
      ) : null}
    </div>
  );
}

async function OverbookedSection() {
  const bookings = await listOverbooked();
  return (
    <section aria-label="Overbooked bookings" className="grid gap-2">
      <h3 className="font-medium">Overbooked stays ({bookings.length})</h3>
      {bookings.length === 0 ? (
        <p className="text-sm text-muted-foreground">No overbooked stays.</p>
      ) : (
        <ul className="grid gap-1 text-sm">
          {bookings.map((b) => (
            <li key={b.id}>
              <Link href={`/admin/bookings/${b.reference}`} className="font-medium underline underline-offset-4">{b.reference}</Link>{" "}
              {b.guestName ?? "—"}, {stayDateLabel(b.checkIn)} to {stayDateLabel(b.checkOut)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function OtaPage(props: PageProps<"/admin/ota">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading OTA…</p>}>
      <Ota searchParams={props.searchParams} />
    </Suspense>
  );
}
