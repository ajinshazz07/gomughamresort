import {
  AddressBookIcon, BedIcon, CompassIcon, FlowerLotusIcon, ForkKnifeIcon, HouseLineIcon, ImagesIcon, InfoIcon, ListChecksIcon,
  type Icon,
} from "@/shared/ui/icons";

/** Icon for each home-page section link, shared by the menu drawer and the footer. Unknown links get none. */
const BY_HASH: Record<string, Icon> = {
  "#home": HouseLineIcon, "#about": InfoIcon, "#accommodation": BedIcon, "#experiences": CompassIcon, "#dining": ForkKnifeIcon,
  "#wellness": FlowerLotusIcon, "#gallery": ImagesIcon, "#resort-policy": ListChecksIcon, "#contact": AddressBookIcon,
};

export function sectionIcon(href: string): Icon | undefined {
  return BY_HASH[href.slice(href.indexOf("#"))];
}
