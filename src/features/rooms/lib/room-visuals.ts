import { ArmchairIcon, BedIcon, CheckIcon, DoorOpenIcon, SnowflakeIcon, TreeIcon, WavesIcon, WifiHighIcon } from "@/shared/ui/icons";
import type { Icon } from "@/shared/ui/icons";
import type { MediaItem } from "@/shared/lib/media-url";

/** Icon for an amenity line. Unknown amenities get a tick, so any text an editor types still shows. */
export function amenityIcon(label: string): Icon {
  const l = label.toLowerCase();
  if (l.includes("sea")) return WavesIcon;
  if (l.includes("balcon")) return DoorOpenIcon;
  if (l.includes("air")) return SnowflakeIcon;
  if (l.includes("wi-fi") || l.includes("wifi")) return WifiHighIcon;
  if (l.includes("garden")) return TreeIcon;
  if (l.includes("sit-out") || l.includes("sit out")) return ArmchairIcon;
  if (l.includes("bedroom") || l.includes("bed")) return BedIcon;
  return CheckIcon;
}

/** Photos used for a room type until an editor attaches some in the media library. The first one is the cover. */
const FALLBACK: Record<string, string[]> = {
  "deluxe-sea-view": ["deluxe-sea-view.webp", "deluxe-sea-view-2.jpg", "deluxe-sea-view-3.jpg", "deluxe-sea-view-4.avif"],
  "garden-cottage": ["garden-cottage.jpg", "garden-cottage-2.jpg", "garden-cottage-3.jpg", "garden-cottage-4.jpg"],
  "family-suite": ["family-suite.jpg", "family-suite-2.jpg", "family-suite-3.jpg"],
};

export function roomFallbackGallery(slug: string, name: string): MediaItem[] {
  return (FALLBACK[slug] ?? []).map((file, i) => ({ id: `fallback-${slug}-${i}`, url: `/assets/images/${file}`, alt: `${name} at Gomugham, photo ${i + 1}`, width: null, height: null }));
}

export function roomFallbackImage(slug: string, name: string): MediaItem | undefined {
  const first = roomFallbackGallery(slug, name)[0];
  return first ? { ...first, id: `fallback-${slug}`, alt: `${name} at Gomugham` } : undefined;
}
