import { describe, expect, it } from "vitest";
import { pageMetaSchema, slugSchema, slugify } from "@/features/cms/lib/page-meta";

describe("slugs", () => {
  it("refuses reserved addresses", () => {
    const r = slugSchema.safeParse("admin");
    expect(r.success).toBe(false);
    expect(r.error!.issues[0].message).toBe("That address is reserved. Choose another.");
    expect(slugSchema.safeParse("login").success).toBe(false);
  });

  it("refuses badly formed slugs", () => {
    for (const s of ["About Us", "about--us", "-about", "about_us", "a".repeat(61)]) {
      expect(slugSchema.safeParse(s).success).toBe(false);
    }
    expect(slugSchema.safeParse("about-us").success).toBe(true);
  });

  it("makes slugs from titles", () => {
    expect(slugify("About Us & Contact!")).toBe("about-us-contact");
    expect(slugify("  Spa   Treatments ")).toBe("spa-treatments");
    expect(slugify("Ayurvéda")).toBe("ayurveda");
  });
});

describe("pageMetaSchema", () => {
  const base = { title: "About", slug: "about", noIndex: false, showInNav: true, navOrder: 1 };
  it("accepts a minimal page", () => expect(pageMetaSchema.safeParse(base).success).toBe(true));
  it("limits SEO lengths", () => {
    expect(pageMetaSchema.safeParse({ ...base, seoTitle: "x".repeat(71) }).success).toBe(false);
    expect(pageMetaSchema.safeParse({ ...base, seoDescription: "x".repeat(161) }).success).toBe(false);
  });
  it("needs an https canonical URL", () => {
    expect(pageMetaSchema.safeParse({ ...base, canonicalUrl: "http://x.example" }).success).toBe(false);
    expect(pageMetaSchema.safeParse({ ...base, canonicalUrl: "https://x.example/about" }).success).toBe(true);
  });
});
