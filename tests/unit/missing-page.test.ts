import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isMissingPage } from "@/server/routing/missing-page";

const published = async (table: string, slug: string) => (table === "cms_pages" && slug === "spa") || (table === "room_types" && slug === "garden-cottage");
const missing = (path: string) => isMissingPage(path, published);

describe("missing pages", () => {
  it.each(["/nothing-here", "/file.zip", "/Bad_Slug", "/rooms/nothing", "/occasions/nothing"])("%s is missing", async (path) => {
    expect(await missing(path)).toBe(true);
  });

  it.each(["/", "/spa", "/home", "/rooms", "/rooms/garden-cottage", "/occasions/gift-card", "/login", "/my-bookings", "/sitemap.xml", "/robots.txt", "/admin/bookings", "/rooms/a/b"])(
    "%s is left to the page itself",
    async (path) => {
      expect(await missing(path)).toBe(false);
    },
  );

  it("never claims a built-in page is missing, including ones added later", async () => {
    const folders = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .flatMap((e) => (e.name.startsWith("(") ? folders(`${dir}/${e.name}`) : [e.name]))
        .filter((name) => !name.startsWith("[") && name !== "occasions");
    for (const name of folders("src/app")) expect(await isMissingPage(`/${name}`, async () => false), name).toBe(false);
  });
});
