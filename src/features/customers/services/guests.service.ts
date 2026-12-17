import "server-only";
import { createClient } from "@/server/supabase/server";
import { UserFacingError } from "@/shared/lib/action-error";
import { guestSchema, type GuestInput } from "@/features/customers/schemas/guest";
import { requirePermission } from "@/features/auth/services/session";
import { logAdminAction } from "@/server/audit/audit.service";

export const GUESTS_PER_PAGE = 25;

export type Guest = { id: string; fullName: string | null; email: string; phone: string | null; createdAt: string };

function toGuest(r: { id: string; full_name: string | null; email: string; phone: string | null; created_at: string }): Guest {
  return { id: r.id, fullName: r.full_name, email: r.email, phone: r.phone, createdAt: r.created_at };
}

/** Customers only (staff never appear). Search matches name, email or phone. */
export async function listGuests(search: string, page: number): Promise<{ guests: Guest[]; total: number }> {
  await requirePermission("guests.view");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_guests", { p_search: search.slice(0, 100), p_page: Math.max(1, Math.floor(page) || 1) });
  if (error) throw error;
  return { guests: data.map(toGuest), total: Number(data[0]?.total_count ?? 0) };
}

export async function getGuest(id: string): Promise<Guest | null> {
  await requirePermission("guests.view");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_guests", { p_search: "", p_page: 1, p_id: id });
  if (error) throw error;
  return data[0] ? toGuest(data[0]) : null;
}

export async function updateGuest(id: string, input: GuestInput): Promise<void> {
  const user = await requirePermission("guests.manage");
  const v = guestSchema.parse(input);
  const before = await getGuest(id);
  if (!before) throw new UserFacingError("That guest no longer exists.");
  const next = { full_name: v.fullName, phone: v.phone || null };
  const fields = [
    (before.fullName ?? "") !== v.fullName && "fullName",
    (before.phone ?? "") !== (v.phone ?? "") && "phone",
  ].filter((f): f is string => Boolean(f));
  if (!fields.length) return;

  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").update(next).eq("id", id).eq("role", "customer").select("id");
  if (error) throw error;
  if (!data.length) throw new UserFacingError("That guest no longer exists.");
  // Field names only: guest details stay out of the audit log.
  await logAdminAction({ actorId: user.id, action: "guest.updated", entityType: "profile", entityId: id, metadata: { fields } });
}
