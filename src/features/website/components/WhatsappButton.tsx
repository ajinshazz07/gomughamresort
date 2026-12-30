import { WhatsappLogoIcon } from "@/shared/ui/icons";

/** The round WhatsApp button, bottom right: one tap opens the chat with the resort, in a new tab, with a message ready to send. */
export function WhatsappButton({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp (opens in a new tab)"
      className="fixed right-4 bottom-24 z-40 grid size-14 place-items-center rounded-full bg-[#25D366] text-white shadow-[0_10px_26px_rgba(43,31,61,0.22)] transition-transform duration-300 ease-out hover:scale-105 focus-visible:ring-4 focus-visible:ring-[#25D366]/40 focus-visible:outline-none md:right-6 lg:bottom-6 motion-reduce:hover:scale-100"
    >
      <WhatsappLogoIcon weight="fill" className="size-8" aria-hidden="true" />
    </a>
  );
}
