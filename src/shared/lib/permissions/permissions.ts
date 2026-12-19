/**
 * Permission codes from docs/architecture/roles-and-permissions.md §3.
 * Names only: which role has which permission lives in the database (role_permissions).
 */
export const PERMISSIONS = [
  "dashboard.view",
  "cms.view",
  "cms.edit",
  "cms.publish",
  "media.manage",
  "rooms.view",
  "rooms.manage",
  "rooms.status",
  "rates.view",
  "rates.manage",
  "inventory.view",
  "inventory.manage",
  "bookings.view",
  "bookings.create",
  "bookings.update",
  "bookings.cancel",
  "guests.view",
  "guests.manage",
  "payments.view",
  "refunds.create",
  "ota.view",
  "ota.sync",
  "ota.manage",
  "enquiries.view",
  "enquiries.manage",
  "reports.view",
  "settings.view",
  "settings.manage",
  "staff.manage",
  "audit.view",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export function hasPermission(perms: readonly string[], p: Permission): boolean {
  return perms.includes(p);
}

export function canAccessAdminPanel(perms: readonly string[]): boolean {
  return hasPermission(perms, "dashboard.view");
}
