import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { IMAGE_SLOT_KEYS, IMAGE_SLOTS, pickImage, slotSetting } from "@/features/website/lib/site-images";

describe("site image slots", () => {
  it("has a unique key and a built-in photo for every slot", () => {
    expect(new Set(IMAGE_SLOT_KEYS).size).toBe(IMAGE_SLOTS.length);
    for (const slot of IMAGE_SLOTS) {
      expect(slot.fallback.src).toMatch(/^\/assets\/images\//);
      expect(slot.fallback.alt.length).toBeGreaterThan(5);
    }
  });

  it("is seeded by the migration, so saving a slot always finds its row", () => {
    const sql = readFileSync("supabase/migrations/20261219000002_site_images.sql", "utf8");
    for (const key of IMAGE_SLOT_KEYS) expect(sql, key).toContain(`'${slotSetting(key)}'`);
  });

  it("uses the editor's photo when one is chosen, else the built-in photo", () => {
    const fallback = { src: "/assets/images/a.jpg", alt: "Original" };
    expect(pickImage(undefined, "dining", fallback)).toBe(fallback);
    expect(pickImage({}, "dining", fallback)).toBe(fallback);
    const mine = { src: "https://x/y.jpg", alt: "Mine" };
    expect(pickImage({ dining: mine }, "dining", fallback)).toBe(mine);
    expect(pickImage({ gallery1: mine }, "dining", fallback)).toBe(fallback);
  });
});
