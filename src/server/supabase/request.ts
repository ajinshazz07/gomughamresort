import "server-only";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/shared/lib/env";
import { createClient } from "@/server/supabase/server";
import type { Database } from "@/types/database";

export type Db = SupabaseClient<Database>;

/**
 * The Supabase client for an API request, acting as the signed-in user: from `Authorization: Bearer <access token>`
 * (another front end or a mobile app) or else from the website's session cookie. RLS applies either way.
 */
export async function getRequestSupabase(request: Request): Promise<{ db: Db; userId: string | null }> {
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (token) {
    const env = publicEnv();
    const db = createSupabaseClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data } = await db.auth.getUser(token);
    return { db, userId: data.user?.id ?? null };
  }
  const db = (await createClient()) as unknown as Db;
  const { data } = await db.auth.getUser();
  return { db, userId: data.user?.id ?? null };
}
