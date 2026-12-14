import { revalidateTag } from "next/cache";

/**
 * Test helper: e2e setup writes CMS rows straight to the database, which skips the
 * updateTag('cms') call the admin actions make. Disabled in production builds.
 */
export async function POST() {
  if (process.env.NODE_ENV === "production") return new Response(null, { status: 404 });
  revalidateTag("cms", { expire: 0 });
  revalidateTag("rooms", { expire: 0 });
  return new Response(null, { status: 204 });
}
