import { getPublicSettings } from "@/features/cms/services/public-cms.service";
import { WhatsappLogoIcon } from "@/shared/ui/icons";

/** Floating WhatsApp enquiry button, bottom right on every public page. Hidden until a WhatsApp number is set in the admin. */
export async function WhatsappFab() {
  const s = await getPublicSettings();
  const digits = s.whatsapp.replace(/\D/g, "");
  if (!digits) return null;
  const text = `Hello ${s.resort_name || "Gomugham"}, I would like to enquire about a stay.`;
  return (
    <a
      href={`https://wa.me/${digits}?text=${encodeURIComponent(text)}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Enquire on WhatsApp (opens in a new tab)"
      className="fixed right-4 bottom-24 z-40 inline-flex size-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg shadow-black/25 transition-transform duration-200 hover:scale-105 focus-visible:ring-4 focus-visible:ring-[#25D366]/40 focus-visible:outline-none md:right-6 lg:bottom-6"
    >
      <WhatsappLogoIcon weight="fill" className="size-8" aria-hidden="true" />
    </a>
  );
}
