import { describe, expect, it } from "vitest";
import { SparkleIcon, WavesIcon } from "@/shared/ui/icons";
import { FACILITY_ICON_NAMES, facilityIcon, facilityInputSchema } from "@/features/cms/lib/facility-icons";

describe("facility icons", () => {
  it("offers a fixed list of icons", () => {
    expect(FACILITY_ICON_NAMES).toContain("waves");
    expect(FACILITY_ICON_NAMES).toHaveLength(12);
  });

  it("falls back to sparkles for an unknown icon", () => {
    expect(facilityIcon("waves")).toBe(WavesIcon);
    expect(facilityIcon("skull")).toBe(SparkleIcon);
  });

  it("validates facility input", () => {
    expect(facilityInputSchema.safeParse({ name: "Pool", description: "", icon: "waves" }).success).toBe(true);
    expect(facilityInputSchema.safeParse({ name: "Pool", description: "", icon: "skull" }).success).toBe(false);
    expect(facilityInputSchema.safeParse({ name: "", description: "", icon: "waves" }).success).toBe(false);
    expect(facilityInputSchema.safeParse({ name: "Pool", description: "x".repeat(501), icon: "waves" }).success).toBe(false);
  });
});
