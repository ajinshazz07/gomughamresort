import "server-only";
import { createClient } from "@/server/supabase/server";
import { UserFacingError } from "@/shared/lib/action-error";
import { requirePermission } from "@/features/auth/services/session";
import { logAdminAction } from "@/server/audit/audit.service";

export type Enquiry = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  checkIn: string | null;
  checkOut: string | null;
  guests: number | null;
  message: string;
  status: "new" | "handled";
  createdAt: string;
};

/** Newest first; new enquiries before handled ones. Needs enquiries.view (also enforced by RLS). */
export async function listEnquiries(): Promise<Enquiry[]> {
  await requirePermission("enquiries.view");
  const { data, error } = await (await createClient())
    .from("enquiries")
    .select("id, name, phone, email, check_in, check_out, guests, message, status, created_at")
    .order("status", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return data.map((r) => ({
    id: r.id, name: r.name, phone: r.phone, email: r.email, checkIn: r.check_in, checkOut: r.check_out,
    guests: r.guests, message: r.message, status: r.status as Enquiry["status"], createdAt: r.created_at,
  }));
}

export async function setEnquiryHandled(id: string, handled: boolean): Promise<void> {
  const user = await requirePermission("enquiries.manage");
  const { data, error } = await (await createClient())
    .from("enquiries")
    .update({ status: handled ? "handled" : "new", handled_by: handled ? user.id : null, handled_at: handled ? new Date().toISOString() : null })
    .eq("id", id)
    .select("id");
  if (error) throw error;
  if (!data.length) throw new UserFacingError("That enquiry no longer exists.");
  await logAdminAction({ actorId: user.id, action: handled ? "enquiry.handled" : "enquiry.reopened", entityType: "enquiry", entityId: id });
}
