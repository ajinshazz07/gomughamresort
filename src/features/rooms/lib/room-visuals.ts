import { Armchair, BedDouble, Check, DoorOpen, Snowflake, Trees, Waves, Wifi, type LucideIcon } from "lucide-react";
import type { MediaItem } from "@/shared/lib/media-url";

/** Icon for an amenity line. Unknown amenities get a tick, so any text an editor types still shows. */
export function amenityIcon(label: string): LucideIcon {
  const l = label.toLowerCase();
  if (l.includes("sea")) return Waves;
  if (l.includes("balcon")) return DoorOpen;
  if (l.includes("air")) return Snowflake;
  if (l.includes("wi-fi") || l.includes("wifi")) return Wifi;
  if (l.includes("garden")) return Trees;
  if (l.includes("sit-out") || l.includes("sit out")) return Armchair;
  if (l.includes("bedroom") || l.includes("bed")) return BedDouble;
  return Check;
}

/** Photos used for a room type until an editor attaches one in the media library. */
const FALLBACK: Record<string, string> = {
  "deluxe-sea-view": "/assets/images/deluxe-sea-view.webp",
  "garden-cottage": "/assets/images/garden-cottage.jpg",
  "family-suite": "/assets/images/family-suite.jpg",
};

export function roomFallbackImage(slug: string, name: string): MediaItem | undefined {
  const url = FALLBACK[slug];
  return url ? { id: `fallback-${slug}`, url, alt: `${name} at Kovalam Resort`, width: null, height: null } : undefined;
}
