import { OCCASION_PAGES } from "@/features/website/occasions/content";
import { createPublicClient } from "@/server/supabase/public";

/*
 * A page that reads its address at request time has already answered "200" by the time it calls notFound().
 * The proxy therefore asks here first, so a missing page, room or occasion answers a real 404.
 */

/** Top-level addresses the app serves itself; every other single segment is a CMS page. */
const BUILT_IN = new Set(["account", "admin", "api", "actions", "auth", "book", "forgot-password", "home", "login", "my-bookings", "register", "reset-password", "rooms", "favicon.ico", "robots.txt", "sitemap.xml"]);
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

type Table = "cms_pages" | "room_types";
type Exists = (table: Table, slug: string) => Promise<boolean>;

/** If the database can't answer, the page is treated as there: a real page must never turn into a 404. */
const published: Exists = async (table, slug) => {
  const db = createPublicClient();
  const { data, error } =
    table === "cms_pages"
      ? await db.from("cms_pages").select("slug").eq("slug", slug).not("published_content", "is", null).limit(1)
      : await db.from("room_types").select("slug").eq("slug", slug).eq("active", true).limit(1);
  if (error) console.error(`missing-page check failed: ${error.message}`);
  return Boolean(error) || Boolean(data?.length);
};

export async function isMissingPage(pathname: string, exists: Exists = published): Promise<boolean> {
  const [first, second, ...rest] = pathname.split("/").filter(Boolean);
  if (!first || rest.length) return false; // the home page, or deeper addresses the router already handles
  if (second) {
    if (first === "occasions") return !OCCASION_PAGES.some((p) => p.slug === second);
    if (first === "rooms") return !SLUG.test(second) || !(await exists("room_types", second));
    return false;
  }
  if (BUILT_IN.has(first)) return false;
  return !SLUG.test(first) || !(await exists("cms_pages", first));
}
