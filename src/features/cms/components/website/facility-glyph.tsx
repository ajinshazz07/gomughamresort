import { createElement } from "react";
import { facilityIcon } from "@/features/cms/lib/facility-icons";

/** A facility's icon by name (unknown names show the default icon). */
export function FacilityGlyph({ name, className }: { name: string; className?: string }) {
  return createElement(facilityIcon(name), { className, weight: "duotone", "aria-hidden": true });
}
