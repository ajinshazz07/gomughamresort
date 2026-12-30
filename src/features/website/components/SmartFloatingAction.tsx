"use client";

import { usePathname } from "next/navigation";
import { ScrollDownButton } from "./ScrollDownButton";
import { WhatsappButton } from "./WhatsappButton";

/**
 * The floating buttons on every public page, bottom right: the WhatsApp button and, above it, a scroll-down hint that
 * shows near the top of the page. With no WhatsApp number saved (`whatsappHref` null) only the hint is there.
 */
export function SmartFloatingAction({ whatsappHref }: { whatsappHref: string | null }) {
  // Checkout has its own WhatsApp link and a bottom bar the floating buttons would cover.
  if (usePathname().startsWith("/book/")) return null;
  return (
    <>
      <ScrollDownButton />
      {whatsappHref ? <WhatsappButton href={whatsappHref} /> : null}
    </>
  );
}
