import type { APIRequestContext } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { createTestUser } from "./users";

/** A new customer signed in through Supabase Auth: the access token works as `Authorization: Bearer`. */
export async function createTestCustomerSession() {
  const user = await createTestUser({ role: "customer" });
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await anon.auth.signInWithPassword({ email: user.email, password: user.password });
  if (error || !data.session) throw error ?? new Error("sign-in failed");
  return { ...user, userId: user.id, accessToken: data.session.access_token };
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/** `address` sets x-real-ip, as the hosting proxy would for a guest on another network. */
export function holdViaApi(request: APIRequestContext, token: string, body: Record<string, unknown>, address?: string) {
  return request.post("/api/bookings/hold", { headers: { ...bearer(token), ...(address ? { "x-real-ip": address } : {}) }, data: body });
}

export function completeViaApi(request: APIRequestContext, token: string, body: Record<string, unknown>) {
  return request.post("/api/bookings", { headers: bearer(token), data: body });
}

export function getViaApi(request: APIRequestContext, token: string, id: string) {
  return request.get(`/api/bookings/${encodeURIComponent(id)}`, { headers: bearer(token) });
}
