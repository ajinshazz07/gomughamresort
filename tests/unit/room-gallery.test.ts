import { describe, expect, it } from "vitest";
import { roomFallbackGallery } from "@/features/rooms/lib/room-visuals";

describe("roomFallbackGallery", () => {
  it("returns the cover first, then the extra photos, for a known room", () => {
    const g = roomFallbackGallery("deluxe-sea-view", "Deluxe Sea View");
    expect(g.length).toBe(4);
    expect(g[0].url).toBe("/assets/images/deluxe-sea-view.webp");
    expect(new Set(g.map((m) => m.id)).size).toBe(g.length);
  });
  it("has photos for every seeded room", () => {
    expect(roomFallbackGallery("garden-cottage", "G").length).toBeGreaterThan(1);
    expect(roomFallbackGallery("family-suite", "F").length).toBeGreaterThan(1);
  });
  it("returns an empty list for an unknown room", () => {
    expect(roomFallbackGallery("nope", "Nope")).toEqual([]);
  });
});
