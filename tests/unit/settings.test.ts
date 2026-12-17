import { describe, expect, it } from "vitest";
import { SETTING_KEYS, settingsSchema } from "@/features/admin/schemas/settings";

describe("settingsSchema", () => {
  it("lists the 11 site settings keys", () => {
    expect(SETTING_KEYS).toHaveLength(11);
  });

  it("validates formats when set", () => {
    expect(settingsSchema.safeParse({ email: "nope" }).success).toBe(false);
    expect(settingsSchema.safeParse({ check_in_time: "25:00" }).success).toBe(false);
    expect(settingsSchema.safeParse({ instagram_url: "http://instagram.com/x" }).success).toBe(false);
    expect(settingsSchema.safeParse({ phone: "call me" }).success).toBe(false);
  });

  it("allows empty values and valid ones", () => {
    expect(settingsSchema.safeParse({ email: "", phone: "", instagram_url: "" }).success).toBe(true);
    expect(
      settingsSchema.safeParse({
        email: "stay@kovalam.example",
        check_in_time: "13:00",
        phone: "+91 98470 12345",
        instagram_url: "https://instagram.com/kovalamresort",
      }).success,
    ).toBe(true);
  });
});
