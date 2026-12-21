"use client";

import { ArrowSquareOutIcon, BedIcon, BellSimpleIcon, CalendarCheckIcon, ChartBarIcon, ChatCircleIcon, CreditCardIcon, FileTextIcon, GearIcon, GlobeIcon, ImageIcon, ListIcon, MagnifyingGlassIcon, SquaresFourIcon, TagIcon, UsersIcon, WarehouseIcon, XIcon } from "@/shared/ui/icons";
import type { Icon } from "@/shared/ui/icons";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { NavIcon } from "../lib/nav";

const ICONS: Record<NavIcon, Icon> = {
  dashboard: SquaresFourIcon, cms: FileTextIcon, siteImages: ImageIcon, rooms: BedIcon, rates: TagIcon, inventory: WarehouseIcon,
  bookings: CalendarCheckIcon, guests: UsersIcon, enquiries: ChatCircleIcon, payments: CreditCardIcon, ota: GlobeIcon, reports: ChartBarIcon, settings: GearIcon,
};

export type ShellNavItem = { label: string; href?: string; icon: NavIcon };
export type ShellAlert = { label: string; href: string; count: number };

function initials(name: string) {
  return name.split(/\s+|@/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "A";
}

/**
 * The admin frame: navy sidebar, top bar with search, alerts and the signed-in person, and the page.
 * One sidebar serves both desktop and phone (on a phone it slides in from the left).
 */
export function AdminShell({
  items, user, canSearch, alerts, signOut, children,
}: {
  items: ShellNavItem[];
  user: { name: string; email: string; role: string };
  canSearch: boolean;
  alerts: ShellAlert[];
  signOut: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const totalAlerts = alerts.reduce((n, a) => n + a.count, 0);

  return (
    <div className="admin-shell min-h-screen bg-background text-foreground md:grid md:grid-cols-[256px_1fr]">
      {open ? <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-black/40 md:hidden" /> : null}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col gap-6 overflow-y-auto bg-[#0f1a40] p-4 text-white transition-transform duration-200 md:sticky md:top-0 md:h-screen md:translate-x-0 md:visible ${open ? "visible translate-x-0" : "invisible -translate-x-full"}`}
      >
        <div className="flex items-center justify-between px-2 pt-1">
          <Link href="/admin/dashboard" className="flex items-center gap-3" onClick={() => setOpen(false)}>
            <span className="grid size-10 place-items-center rounded-xl bg-white/10 text-lg font-semibold tracking-wide text-amber-300 ring-1 ring-white/15">G</span>
            <span className="leading-tight">
              <span className="block font-semibold tracking-wide">Gomugham</span>
              <span className="block text-[11px] tracking-[0.18em] text-white/60 uppercase">Admin</span>
            </span>
          </Link>
          <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-md text-white/70 hover:bg-white/10 md:hidden">
            <XIcon className="size-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Admin" className="grid flex-1 content-start gap-1 text-sm">
          {items.map((s) => {
            const Icon = ICONS[s.icon];
            if (!s.href) {
              return (
                <div key={s.label} title="Coming in a later phase" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-white/40">
                  <Icon weight="light" className="size-5" aria-hidden="true" />
                  <span className="flex-1">{s.label}</span>
                  <span className="text-[10px] tracking-wider uppercase">soon</span>
                </div>
              );
            }
            const active = pathname === s.href || pathname.startsWith(`${s.href}/`);
            return (
              <Link
                key={s.label}
                href={s.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 font-medium transition-colors ${active ? "bg-[#5b4fe0] text-white shadow-lg shadow-[#5b4fe0]/30" : "text-white/75 hover:bg-white/10 hover:text-white"}`}
              >
                <Icon weight={active ? "fill" : "regular"} className="size-5" aria-hidden="true" />
                {s.label}
              </Link>
            );
          })}
        </nav>

        <div className="grid gap-3">
          <div className="relative overflow-hidden rounded-xl bg-[#1b2a63] text-xs [@media(max-height:900px)]:hidden">
            <Image src="/assets/images/hero-aerial-sanctuary.avif" alt="" width={256} height={120} className="h-20 w-full object-cover opacity-80" />
            <div className="grid gap-2 p-3">
              <p className="font-semibold">Your website</p>
              <p className="text-white/70">See what guests see, then book a stay to test it.</p>
              <a href="/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#5b4fe0] px-3 py-2 font-medium hover:bg-[#6b60ea]">
                View website <ArrowSquareOutIcon className="size-4" aria-hidden="true" />
              </a>
            </div>
          </div>
          <div className="[&_button]:w-full [&_button]:justify-start [&_button]:border-white/20 [&_button]:bg-transparent [&_button]:text-white/80 [&_button]:hover:bg-white/10 [&_button]:hover:text-white">{signOut}</div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b bg-background/90 px-4 py-3 backdrop-blur md:px-8">
          <button type="button" aria-label="Open menu" onClick={() => setOpen(true)} className="grid size-9 place-items-center rounded-lg border bg-card md:hidden">
            <ListIcon className="size-5" aria-hidden="true" />
          </button>

          {canSearch ? (
            <form action="/admin/bookings" role="search" className="relative max-w-md flex-1">
              <label htmlFor="admin-search" className="sr-only">Find a booking</label>
              <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                id="admin-search"
                name="q"
                type="search"
                maxLength={100}
                placeholder="Find a booking: reference, name, email, phone"
                className="h-10 w-full rounded-xl border bg-card pr-3 pl-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </form>
          ) : (
            <div className="flex-1" />
          )}

          <details className="relative">
            <summary aria-label={`Alerts${totalAlerts ? `, ${totalAlerts} need attention` : ""}`} className="relative grid size-10 cursor-pointer list-none place-items-center rounded-xl border bg-card [&::-webkit-details-marker]:hidden">
              <BellSimpleIcon className="size-5" aria-hidden="true" />
              {totalAlerts ? <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[11px] font-semibold text-white">{totalAlerts}</span> : null}
            </summary>
            <div className="absolute right-0 mt-2 w-72 rounded-xl border bg-card p-2 text-sm shadow-xl">
              <p className="px-2 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Needs attention</p>
              {alerts.length ? (
                alerts.map((a) => (
                  <Link key={a.href} href={a.href} className="flex items-center justify-between rounded-lg px-2 py-2 hover:bg-muted">
                    <span>{a.label}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${a.count ? "bg-rose-100 text-rose-700" : "bg-muted text-muted-foreground"}`}>{a.count}</span>
                  </Link>
                ))
              ) : (
                <p className="px-2 py-2 text-muted-foreground">Nothing to review right now.</p>
              )}
            </div>
          </details>

          <div className="flex items-center gap-3">
            <div className="hidden text-right leading-tight sm:block">
              <p className="text-sm font-medium">{user.name}</p>
              <p className="text-xs text-muted-foreground capitalize">{user.role}</p>
            </div>
            <span aria-hidden="true" className="grid size-10 place-items-center rounded-full bg-[#5b4fe0] text-sm font-semibold text-white">{initials(user.name)}</span>
          </div>
        </header>
        <main className="flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
