import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/server/supabase/public";
import type { MediaItem } from "@/shared/lib/media-url";
import type { MealPlan } from "@/features/rooms/lib/meal-plans";
import { getMediaByIds } from "@/features/cms/services/public-cms.service";

/*
 * Public room content for the website, cached and tagged 'rooms'. Room type and rate plan
 * actions call updateTag('rooms'). The anon role sees only active room types and active plans
 * (RLS), and never prices or inventory: those come from the availability API.
 */

export type PublicRatePlan = { id: string; name: string; mealPlan: MealPlan; cancellationPolicy: string };

export type PublicRoomType = {
  id: string;
  name: string;
  slug: string;
  description: string;
  maxAdults: number;
  maxChildren: number;
  maxOccupancy: number;
  amenities: string[];
  images: MediaItem[];
  ratePlans: PublicRatePlan[];
};

async function load(slug?: string): Promise<PublicRoomType[]> {
  let query = createPublicClient()
    .from("room_types")
    .select("id, name, slug, description, max_adults, max_children, max_occupancy, amenities, sort_order, room_type_images(media_id, sort_order), rate_plans(id, name, meal_plan, cancellation_policy, sort_order)")
    .eq("active", true)
    .order("sort_order")
    .order("name");
  if (slug) query = query.eq("slug", slug);
  // Throw rather than return nothing: an empty result would be cached for days.
  const { data, error } = await query;
  if (error) throw error;
  const rows = data;
  const media = await getMediaByIds(rows.flatMap((r) => r.room_type_images.map((i) => i.media_id)));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    description: r.description,
    maxAdults: r.max_adults,
    maxChildren: r.max_children,
    maxOccupancy: r.max_occupancy,
    amenities: r.amenities,
    images: [...r.room_type_images]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((i) => media[i.media_id])
      .filter((m): m is MediaItem => Boolean(m)),
    ratePlans: [...r.rate_plans]
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
      .map((p) => ({ id: p.id, name: p.name, mealPlan: p.meal_plan, cancellationPolicy: p.cancellation_policy })),
  }));
}

export async function getPublicRoomTypes(): Promise<PublicRoomType[]> {
  "use cache";
  cacheTag("rooms");
  cacheLife("days");
  return load();
}

export async function getPublicRoomType(slug: string): Promise<PublicRoomType | null> {
  "use cache";
  cacheTag("rooms");
  cacheLife("days");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 60) return null;
  return (await load(slug))[0] ?? null;
}
