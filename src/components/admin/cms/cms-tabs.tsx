"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";

const TABS = [
  { href: "/admin/cms", label: "Pages", match: (p: string) => p === "/admin/cms" || p.startsWith("/admin/cms/pages") || p === "/admin/cms/new" },
  { href: "/admin/cms/media", label: "Media", match: (p: string) => p.startsWith("/admin/cms/media") },
  { href: "/admin/cms/facilities", label: "Facilities", match: (p: string) => p.startsWith("/admin/cms/facilities") },
];

export function CmsTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="CMS" className="flex gap-1 border-b">
      {TABS.map((t) => {
        const active = t.match(pathname);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
              active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
