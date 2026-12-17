import { describe, expect, it } from "vitest";
import { buildPublishedContent } from "@/features/cms/lib/publish";

const page = { title: "About", seo_title: null, seo_description: "Our story", canonical_url: null, og_image_id: null, no_index: false };

describe("buildPublishedContent", () => {
  it("orders sections and falls back to the title for SEO", () => {
    const r = buildPublishedContent(page, [
      { id: "b", section_type: "text", content_json: { body: "Second" }, sort_order: 2 },
      { id: "a", section_type: "hero", content_json: { heading: "First" }, sort_order: 1 },
    ]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.content.version).toBe(1);
    expect(r.content.sections.map((s) => s.id)).toEqual(["a", "b"]);
    expect(r.content.seo.title).toBe("About");
    expect(r.content.seo.description).toBe("Our story");
  });

  it("reports invalid sections by position", () => {
    const r = buildPublishedContent(page, [
      { id: "a", section_type: "hero", content_json: { heading: "Ok" }, sort_order: 0 },
      { id: "b", section_type: "gallery", content_json: { imageIds: [] }, sort_order: 1 },
    ]);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0].sectionId).toBe("b");
    expect(r.errors[0].position).toBe(2);
    expect(r.errors[0].messages.length).toBeGreaterThan(0);
  });

  it("refuses an empty page", () => {
    const r = buildPublishedContent(page, []);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0].messages).toEqual(["Add at least one section before publishing."]);
  });

  it("stores the parsed content, dropping unknown fields", () => {
    const r = buildPublishedContent(page, [
      { id: "a", section_type: "text", content_json: { body: "Hi", extra: "nope" }, sort_order: 0 },
    ]);
    expect(r.ok && r.content.sections[0].content).toEqual({ body: "Hi" });
  });
});

describe("menu settings in the snapshot", () => {
  it("freezes show-in-menu and menu position at publish time", () => {
    const r = buildPublishedContent({ ...page, show_in_nav: true, nav_order: 3 }, [
      { id: "a", section_type: "text", content_json: { body: "Hi" }, sort_order: 0 },
    ]);
    expect(r.ok && r.content.nav).toEqual({ show: true, order: 3 });
  });

  it("defaults to hidden from the menu", () => {
    const r = buildPublishedContent(page, [{ id: "a", section_type: "text", content_json: { body: "Hi" }, sort_order: 0 }]);
    expect(r.ok && r.content.nav).toEqual({ show: false, order: 0 });
  });
});
