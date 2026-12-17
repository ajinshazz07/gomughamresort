import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { formatJoined } from "@/features/customers/components/admin/format";
import { requirePagePermission } from "@/features/auth/services/session";
import { GUESTS_PER_PAGE, listGuests } from "@/features/customers/services/guests.service";

export const metadata: Metadata = { title: "Guests" };

async function Guests({ searchParams }: { searchParams: PageProps<"/admin/guests">["searchParams"] }) {
  await requirePagePermission("guests.view");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const page = Math.max(1, Number(typeof params.page === "string" ? params.page : 1) || 1);
  const { guests, total } = await listGuests(q, page);
  const pages = Math.max(1, Math.ceil(total / GUESTS_PER_PAGE));
  const href = (p: number) => `/admin/guests?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`;

  return (
    <div className="grid gap-6">
      <h2 className="text-lg font-semibold">Guests</h2>
      <form action="/admin/guests" role="search" className="flex max-w-lg items-end gap-2">
        <div className="grid flex-1 gap-2">
          <Label htmlFor="guest-search">Search guests</Label>
          <Input id="guest-search" name="q" type="search" defaultValue={q} placeholder="Name, email or phone" maxLength={100} />
        </div>
        <button type="submit" className={buttonVariants()}>Search</button>
      </form>
      {guests.length ? (
        <div className="relative overflow-x-auto rounded-xl border">
          <table aria-label="Guests" className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th scope="col" className="p-3">Name</th>
                <th scope="col" className="p-3">Email</th>
                <th scope="col" className="p-3">Phone</th>
                <th scope="col" className="p-3">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {guests.map((g) => (
                <tr key={g.id}>
                  <td className="p-3">
                    <Link href={`/admin/guests/${g.id}`} className="font-medium hover:underline">{g.fullName || "(no name)"}</Link>
                  </td>
                  <td className="p-3">{g.email}</td>
                  <td className="p-3">{g.phone}</td>
                  <td className="p-3">{formatJoined(g.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No guests found.</p>
      )}
      {pages > 1 ? (
        <nav aria-label="Pages" className="flex items-center gap-3 text-sm">
          {page > 1 ? <Link href={href(page - 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>Previous</Link> : null}
          <span>Page {page} of {pages}</span>
          {page < pages ? <Link href={href(page + 1)} className={buttonVariants({ variant: "outline", size: "sm" })}>Next</Link> : null}
        </nav>
      ) : null}
    </div>
  );
}

export default function GuestsPage(props: PageProps<"/admin/guests">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading guests…</p>}>
      <Guests searchParams={props.searchParams} />
    </Suspense>
  );
}
