"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";

export async function signOut(redirectTo: "/" | "/admin/login"): Promise<never> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(redirectTo === "/admin/login" ? "/admin/login" : "/");
}
