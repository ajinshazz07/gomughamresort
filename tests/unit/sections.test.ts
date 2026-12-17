import { describe, expect, it } from "vitest";
import { SECTION_LABELS, SECTION_TYPES, defaultSectionContent, parseSectionContent } from "@/features/cms/schemas/sections";

const id = "3f0c2b1e-8a4d-4c6b-9e2f-1a2b3c4d5e6f";

describe("section schemas", () => {
  it("covers the v1 section types (room cards added in Phase 3)", () => {
    expect(SECTION_TYPES).toEqual(["hero", "text", "image", "gallery", "faq", "cta", "facilities", "room_cards"]);
  });

  it("accepts script text as plain text (the renderer escapes it)", () => {
    expect(parseSectionContent("text", { body: "<script>alert(1)</script>" }).ok).toBe(true);
  });

  it("refuses unsafe button links", () => {
    for (const href of ["javascript:alert(1)", "//evil.example", "http://plain.example", "data:text/html,x"]) {
      expect(parseSectionContent("cta", { heading: "Book", buttonLabel: "Go", buttonHref: href }).ok).toBe(false);
    }
  });

  it("accepts same-site paths and https, mailto and tel links", () => {
    for (const href of ["/contact", "https://wa.me/919847012345", "mailto:stay@example.com", "tel:+919847012345"]) {
      expect(parseSectionContent("cta", { heading: "Book", buttonLabel: "Go", buttonHref: href }).ok).toBe(true);
    }
  });

  it("needs both or neither of the hero button label and link", () => {
    expect(parseSectionContent("hero", { heading: "Hi", ctaLabel: "Book" }).ok).toBe(false);
    expect(parseSectionContent("hero", { heading: "Hi", ctaLabel: "Book", ctaHref: "/book" }).ok).toBe(true);
    expect(parseSectionContent("hero", { heading: "Hi" }).ok).toBe(true);
  });

  it("needs at least one gallery image and valid image ids", () => {
    expect(parseSectionContent("gallery", { imageIds: [] }).ok).toBe(false);
    expect(parseSectionContent("gallery", { imageIds: ["not-a-uuid"] }).ok).toBe(false);
    expect(parseSectionContent("gallery", { imageIds: [id] }).ok).toBe(true);
  });

  it("validates FAQ items", () => {
    expect(parseSectionContent("faq", { items: [{ question: "Pets?", answer: "Yes" }] }).ok).toBe(true);
    expect(parseSectionContent("faq", { items: [{ question: "", answer: "Yes" }] }).ok).toBe(false);
  });

  it("returns readable error messages", () => {
    const r = parseSectionContent("cta", { heading: "Book", buttonLabel: "Go", buttonHref: "javascript:x" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toContain("Use a page path like /contact, or an https://, mailto: or tel: link.");
  });

  it("has a default for every type", () => {
    for (const t of SECTION_TYPES) expect(defaultSectionContent(t)).toBeTypeOf("object");
  });
});

describe("room cards section", () => {
  const id = (n: number) => `6f1c2d3e-4b5a-4c6d-8e7f-${String(n).padStart(12, "0")}`;
  it("accepts no room types (= all active types) and a heading", () => {
    expect(parseSectionContent("room_cards", { roomTypeIds: [] }).ok).toBe(true);
    expect(parseSectionContent("room_cards", { heading: "Stay with us", roomTypeIds: [id(1), id(2)] }).ok).toBe(true);
  });
  it("allows at most 12 room types", () => {
    expect(parseSectionContent("room_cards", { roomTypeIds: Array.from({ length: 13 }, (_, i) => id(i)) }).ok).toBe(false);
  });
  it("is labelled and has a default", () => {
    expect(SECTION_LABELS.room_cards).toBe("Room cards");
    expect(defaultSectionContent("room_cards")).toEqual({ heading: "Our rooms", roomTypeIds: [] });
  });
});

describe("hero animation", () => {
  it("accepts the waves animation and defaults to none", () => {
    const r = parseSectionContent("hero", { heading: "Hi", animation: "waves" });
    expect(r.ok && r.data.animation).toBe("waves");
    const d = parseSectionContent("hero", { heading: "Hi" });
    expect(d.ok && d.data.animation).toBe("none");
  });
  it("rejects an unknown animation", () => {
    expect(parseSectionContent("hero", { heading: "Hi", animation: "fireworks" }).ok).toBe(false);
  });
});

describe("hero fade", () => {
  it("defaults to a medium fade from the left", () => {
    const r = parseSectionContent("hero", { heading: "Hi" });
    expect(r.ok && r.data.fadeStrength).toBe("medium");
    expect(r.ok && r.data.fadeDirection).toBe("left");
  });
  it("accepts light and strong fades and a bottom direction", () => {
    const r = parseSectionContent("hero", { heading: "Hi", fadeStrength: "strong", fadeDirection: "bottom" });
    expect(r.ok && r.data.fadeStrength).toBe("strong");
    expect(r.ok && r.data.fadeDirection).toBe("bottom");
  });
  it("rejects unknown fade values", () => {
    expect(parseSectionContent("hero", { heading: "Hi", fadeStrength: "extreme" }).ok).toBe(false);
    expect(parseSectionContent("hero", { heading: "Hi", fadeDirection: "up" }).ok).toBe(false);
  });
});
