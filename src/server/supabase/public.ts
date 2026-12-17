import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/shared/lib/env";
import type { Database } from "@/types/database";

/** Anonymous client with no cookies or session: safe inside 'use cache' (same result for every visitor). */
export function createPublicClient() {
  const env = publicEnv();
  return createSupabaseClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
