import Link from "next/link";
import { hasPermission, type Permission } from "@/shared/lib/permissions/permissions";

/** Sections from the design spec §11. Only those built so far have an href. */
const SECTIONS: { label: string; permission: Permission; href?: string }[] = [
  { label: "Dashboard", permission: "dashboard.view", href: "/admin/dashboard" },
  { label: "CMS", permission: "cms.view", href: "/admin/cms" },
  { label: "Site images", permission: "media.manage", href: "/admin/site-images" },
  { label: "Rooms", permission: "rooms.view", href: "/admin/rooms" },
  { label: "Rates", permission: "rates.view", href: "/admin/rates" },
  { label: "Inventory", permission: "inventory.view", href: "/admin/inventory" },
  { label: "Bookings", permission: "bookings.view", href: "/admin/bookings" },
  { label: "Guests", permission: "guests.view", href: "/admin/guests" },
  { label: "Enquiries", permission: "enquiries.view", href: "/admin/enquiries" },
  { label: "Payments", permission: "payments.view", href: "/admin/payments" },
  { label: "OTA", permission: "ota.view", href: "/admin/ota" },
  { label: "Reports", permission: "reports.view" },
  { label: "Settings", permission: "settings.view", href: "/admin/settings" },
];

export function AdminSidebar({ permissions }: { permissions: readonly string[] }) {
  const visible = SECTIONS.filter((s) => hasPermission(permissions, s.permission));
  return (
    <nav aria-label="Admin" className="grid gap-1 text-sm">
      {visible.map((s) =>
        s.href ? (
          <Link key={s.label} href={s.href} className="rounded-md px-3 py-2 font-medium hover:bg-muted">
            {s.label}
          </Link>
        ) : (
          <div key={s.label} title="Coming in a later phase" className="flex items-center justify-between rounded-md px-3 py-2 text-muted-foreground">
            <span>{s.label}</span>
            <span className="text-xs">soon</span>
          </div>
        ),
      )}
    </nav>
  );
}
