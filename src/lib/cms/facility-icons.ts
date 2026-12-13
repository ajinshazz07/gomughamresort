import {
  Baby, Car, Coffee, Dog, Dumbbell, Flower2, ShieldCheck, Sparkles, Sun, Utensils, Waves, Wifi,
  type LucideIcon,
} from "lucide-react";

export const FACILITY_ICONS = {
  waves: Waves,
  utensils: Utensils,
  wifi: Wifi,
  car: Car,
  dumbbell: Dumbbell,
  "flower-2": Flower2,
  sun: Sun,
  coffee: Coffee,
  baby: Baby,
  dog: Dog,
  sparkles: Sparkles,
  "shield-check": ShieldCheck,
} satisfies Record<string, LucideIcon>;

export type FacilityIcon = keyof typeof FACILITY_ICONS;
export const FACILITY_ICON_NAMES = Object.keys(FACILITY_ICONS) as FacilityIcon[];

export function facilityIcon(name: string): LucideIcon {
  return FACILITY_ICONS[name as FacilityIcon] ?? Sparkles;
}
