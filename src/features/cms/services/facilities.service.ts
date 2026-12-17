import "server-only";
import { createClient } from "@/server/supabase/server";
import { UserFacingError } from "@/shared/lib/action-error";
import { facilityInputSchema, type FacilityInput } from "@/features/cms/lib/facility-icons";
import { requirePermission } from "@/features/auth/services/session";

export type AdminFacility = {
  id: string;
  name: string;
  description: string;
  icon: string;
  imageId: string | null;
  isPublished: boolean;
};

async function orderedIds(): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("facilities").select("id").order("sort_order").order("created_at");
  if (error) throw error;
  return data.map((f) => f.id);
}

export async function listFacilities(): Promise<AdminFacility[]> {
  await requirePermission("cms.view");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("facilities")
    .select("id, name, description, icon, image_id, is_published")
    .order("sort_order")
    .order("created_at");
  if (error) throw error;
  return data.map((f) => ({ id: f.id, name: f.name, description: f.description, icon: f.icon, imageId: f.image_id, isPublished: f.is_published }));
}

export async function createFacility(input: FacilityInput): Promise<{ id: string }> {
  await requirePermission("cms.edit");
  const v = facilityInputSchema.parse(input);
  const supabase = await createClient();
  const { data: last } = await supabase.from("facilities").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase
    .from("facilities")
    .insert({ name: v.name, description: v.description, icon: v.icon, image_id: v.imageId, sort_order: (last?.sort_order ?? -1) + 1, is_published: false })
    .select("id")
    .single();
  if (error || !data) throw error ?? new Error("facility insert failed");
  return { id: data.id };
}

export async function updateFacility(id: string, input: FacilityInput): Promise<void> {
  await requirePermission("cms.edit");
  const v = facilityInputSchema.parse(input);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("facilities")
    .update({ name: v.name, description: v.description, icon: v.icon, image_id: v.imageId })
    .eq("id", id)
    .select("id");
  if (error) throw error;
  if (!data.length) throw new UserFacingError("That facility no longer exists.");
}

export async function deleteFacility(id: string): Promise<void> {
  await requirePermission("cms.edit");
  const supabase = await createClient();
  const { error } = await supabase.from("facilities").delete().eq("id", id);
  if (error) throw error;
}

export async function moveFacility(id: string, direction: "up" | "down"): Promise<void> {
  await requirePermission("cms.edit");
  const order = await orderedIds();
  const index = order.indexOf(id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= order.length) return;
  [order[index], order[target]] = [order[target], order[index]];
  const supabase = await createClient();
  for (const [i, fid] of order.entries()) {
    const { error } = await supabase.from("facilities").update({ sort_order: i }).eq("id", fid);
    if (error) throw error;
  }
}

export async function setFacilityPublished(id: string, published: boolean): Promise<void> {
  await requirePermission("cms.publish");
  const supabase = await createClient();
  const { data, error } = await supabase.from("facilities").update({ is_published: published }).eq("id", id).select("id");
  if (error) throw error;
  if (!data.length) throw new UserFacingError("That facility no longer exists.");
}
