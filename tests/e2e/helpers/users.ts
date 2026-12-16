import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

type Role = "customer" | "front_desk" | "editor" | "manager" | "admin";

function admin() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Creates a confirmed user with the given role (service role, like scripts/create-admin.ts). */
export async function createTestUser({ role, active = true }: { role: Role; active?: boolean }) {
  const email = `${role}+${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.test`;
  const password = "Kovalam-staff-1";
  const fullName = `Test ${role}`;
  const client = admin();

  const { data, error } = await client.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error || !data.user) throw error ?? new Error("createUser failed");

  if (role !== "customer" || !active) {
    const { error: updateError } = await client
      .from("profiles")
      .update({ role, is_active: active })
      .eq("id", data.user.id);
    if (updateError) throw updateError;
  }
  return { id: data.user.id, email, password, fullName };
}
