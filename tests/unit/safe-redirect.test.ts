import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "@/shared/lib/safe-redirect";

describe("safeRedirectPath", () => {
  it("keeps same-site paths", () => {
    expect(safeRedirectPath("/my-bookings")).toBe("/my-bookings");
    expect(safeRedirectPath("/my-bookings?x=1")).toBe("/my-bookings?x=1");
  });

  it("rejects protocol-relative and absolute URLs", () => {
    expect(safeRedirectPath("//evil.example")).toBe("/");
    expect(safeRedirectPath("https://evil.example")).toBe("/");
    expect(safeRedirectPath("/\\evil.example")).toBe("/");
    expect(safeRedirectPath("javascript:alert(1)")).toBe("/");
  });

  it("rejects control characters that browsers strip (tab/newline tricks)", () => {
    expect(safeRedirectPath("/\t/evil.example")).toBe("/");
    expect(safeRedirectPath("/\n/evil.example")).toBe("/");
    expect(safeRedirectPath("/\r/evil.example")).toBe("/");
    expect(safeRedirectPath(decodeURIComponent("/%09/evil.example"))).toBe("/");
    expect(safeRedirectPath("/ /evil.example")).toBe("/");
  });

  it("keeps the path, query and hash of a same-site URL", () => {
    expect(safeRedirectPath("/my-bookings?x=1#top")).toBe("/my-bookings?x=1#top");
  });

  it("uses the fallback for empty values", () => {
    expect(safeRedirectPath(undefined, "/admin/dashboard")).toBe("/admin/dashboard");
    expect(safeRedirectPath(null)).toBe("/");
    expect(safeRedirectPath("")).toBe("/");
  });
});
