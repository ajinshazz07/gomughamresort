import type { Metadata } from "next";
import { Suspense } from "react";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { requirePagePermission } from "@/features/auth/services/session";
import { HandledButton } from "@/features/contact/components/handled-button";
import { listEnquiries } from "@/features/contact/services/enquiries-admin.service";

export const metadata: Metadata = { title: "Enquiries" };

async function Enquiries() {
  const user = await requirePagePermission("enquiries.view");
  const canManage = hasPermission(user.permissions, "enquiries.manage");
  const rows = await listEnquiries();
  return (
    <div className="grid gap-6">
      <h2 className="text-lg font-semibold">Enquiries</h2>
      {rows.length ? (
        <ul className="grid gap-3">
          {rows.map((e) => (
            <li key={e.id} className="grid gap-2 rounded-xl border p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{e.name} <span className={e.status === "new" ? "ml-2 rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-900" : "ml-2 rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground"}>{e.status === "new" ? "New" : "Handled"}</span></p>
                <time dateTime={e.createdAt} className="text-xs text-muted-foreground">{new Date(e.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</time>
              </div>
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                <a href={`tel:${e.phone.replace(/[^\d+]/g, "")}`} className="underline-offset-4 hover:underline">{e.phone}</a>
                <a href={`https://wa.me/${e.phone.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">WhatsApp</a>
                {e.email ? <a href={`mailto:${e.email}`} className="underline-offset-4 hover:underline">{e.email}</a> : null}
                {e.checkIn || e.checkOut ? <span>{e.checkIn ?? "?"} → {e.checkOut ?? "?"}</span> : null}
                {e.guests ? <span>{e.guests} guests</span> : null}
              </p>
              <p className="whitespace-pre-wrap">{e.message}</p>
              {canManage ? <div><HandledButton id={e.id} handled={e.status === "handled"} /></div> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No enquiries yet.</p>
      )}
    </div>
  );
}

export default function EnquiriesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading enquiries…</p>}>
      <Enquiries />
    </Suspense>
  );
}
