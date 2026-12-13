import { z } from "zod";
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

export const FACILITY_ICON_LABELS: Record<FacilityIcon, string> = {
  waves: "Pool / sea",
  utensils: "Restaurant",
  wifi: "Wi-Fi",
  car: "Parking",
  dumbbell: "Gym",
  "flower-2": "Spa",
  sun: "Sun deck",
  coffee: "Café",
  baby: "Kids",
  dog: "Pets",
  sparkles: "Other",
  "shield-check": "Security",
};

export const facilityInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(80, "Use at most 80 characters."),
  description: z.string().trim().max(500, "Use at most 500 characters."),
  icon: z.enum(FACILITY_ICON_NAMES as [FacilityIcon, ...FacilityIcon[]], "Choose an icon from the list."),
  imageId: z.union([z.literal(""), z.guid()]).nullish().transform((v) => v || null),
});
export type FacilityInput = z.input<typeof facilityInputSchema>;
