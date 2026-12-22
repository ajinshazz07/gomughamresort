"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { ScrollDownButton } from "./ScrollDownButton";
import { WhatsappEnquiryButton } from "./WhatsappEnquiryButton";

type Props = {
  /** WhatsApp number, digits only (country code first). Empty: the enquiry card offers the enquiry form instead. */
  whatsapp: string;
  resortName: string;
};

/**
 * The floating buttons on every public page, bottom right: the WhatsApp enquiry button (always there) and, above it,
 * a scroll-down hint that shows near the top of the page. They are separate buttons; the only link between them is that
 * the hint steps aside while the enquiry card is open.
 */
export function SmartFloatingAction({ whatsapp, resortName }: Props) {
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  // Checkout has its own WhatsApp link and a bottom bar the floating buttons would cover.
  if (usePathname().startsWith("/book/")) return null;
  return (
    <>
      <ScrollDownButton suppressed={enquiryOpen} />
      <WhatsappEnquiryButton whatsapp={whatsapp} resortName={resortName} open={enquiryOpen} onOpenChange={setEnquiryOpen} />
    </>
  );
}
