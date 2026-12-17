import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/shared/lib/env";
import type { Database } from "@/types/database";
import { serverEnv } from "@/shared/lib/env.server";

/** Service-role client. Bypasses RLS: use only in trusted server code. */
export function createAdminClient() {
  return createSupabaseClient<Database>(publicEnv().NEXT_PUBLIC_SUPABASE_URL, serverEnv().SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
