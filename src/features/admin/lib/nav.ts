import type { Permission } from "@/shared/lib/permissions/permissions";

export type NavIcon =
  | "dashboard" | "cms" | "siteImages" | "rooms" | "rates" | "inventory" | "bookings"
  | "guests" | "enquiries" | "payments" | "ota" | "reports" | "settings";

export type NavSection = { label: string; permission: Permission; icon: NavIcon; href?: string };

/** Sections from the design spec §11. One without an href shows as "soon". */
export const NAV_SECTIONS: NavSection[] = [
  { label: "Dashboard", permission: "dashboard.view", icon: "dashboard", href: "/admin/dashboard" },
  { label: "Bookings", permission: "bookings.view", icon: "bookings", href: "/admin/bookings" },
  { label: "Rooms", permission: "rooms.view", icon: "rooms", href: "/admin/rooms" },
  { label: "Rates", permission: "rates.view", icon: "rates", href: "/admin/rates" },
  { label: "Inventory", permission: "inventory.view", icon: "inventory", href: "/admin/inventory" },
  { label: "Guests", permission: "guests.view", icon: "guests", href: "/admin/guests" },
  { label: "Enquiries", permission: "enquiries.view", icon: "enquiries", href: "/admin/enquiries" },
  { label: "Payments", permission: "payments.view", icon: "payments", href: "/admin/payments" },
  { label: "OTA", permission: "ota.view", icon: "ota", href: "/admin/ota" },
  { label: "CMS", permission: "cms.view", icon: "cms", href: "/admin/cms" },
  { label: "Site images", permission: "media.manage", icon: "siteImages", href: "/admin/site-images" },
  { label: "Reports", permission: "reports.view", icon: "reports", href: "/admin/reports" },
  { label: "Settings", permission: "settings.view", icon: "settings", href: "/admin/settings" },
];
