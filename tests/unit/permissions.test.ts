import { describe, expect, it } from "vitest";
import { PERMISSIONS, canAccessAdminPanel, hasPermission } from "@/shared/lib/permissions/permissions";

describe("permission helpers", () => {
  it("denies the admin panel without dashboard.view", () => {
    expect(canAccessAdminPanel([])).toBe(false);
    expect(canAccessAdminPanel(["cms.view"])).toBe(false);
  });

  it("allows the admin panel with dashboard.view", () => {
    expect(canAccessAdminPanel(["dashboard.view"])).toBe(true);
  });

  it("checks a single permission", () => {
    expect(hasPermission(["cms.edit"], "cms.publish")).toBe(false);
    expect(hasPermission(["cms.edit", "cms.publish"], "cms.publish")).toBe(true);
  });

  it("lists the 28 permission codes from the roles-and-permissions catalogue", () => {
    expect(PERMISSIONS).toHaveLength(28);
    expect(new Set(PERMISSIONS).size).toBe(28);
  });
});
