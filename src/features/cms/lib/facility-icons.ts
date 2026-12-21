import { z } from "zod";
import { BabyIcon, BarbellIcon, CarIcon, CoffeeIcon, DogIcon, FlowerLotusIcon, ForkKnifeIcon, ShieldCheckIcon, SparkleIcon, SunIcon, WavesIcon, WifiHighIcon } from "@/shared/ui/icons";
import type { Icon } from "@/shared/ui/icons";

export const FACILITY_ICONS = {
  waves: WavesIcon,
  utensils: ForkKnifeIcon,
  wifi: WifiHighIcon,
  car: CarIcon,
  dumbbell: BarbellIcon,
  "flower-2": FlowerLotusIcon,
  sun: SunIcon,
  coffee: CoffeeIcon,
  baby: BabyIcon,
  dog: DogIcon,
  sparkles: SparkleIcon,
  "shield-check": ShieldCheckIcon,
} satisfies Record<string, Icon>;

export type FacilityIcon = keyof typeof FACILITY_ICONS;
export const FACILITY_ICON_NAMES = Object.keys(FACILITY_ICONS) as FacilityIcon[];

export function facilityIcon(name: string): Icon {
  return FACILITY_ICONS[name as FacilityIcon] ?? SparkleIcon;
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
