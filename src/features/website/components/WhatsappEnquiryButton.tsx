"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { CalendarCheckIcon, EnvelopeSimpleIcon, WhatsappLogoIcon, XIcon } from "@/shared/ui/icons";

/** How long each icon stays before the next one slides in. */
const CYCLE_MS = 3600;

type Props = {
  /** WhatsApp number, digits only (country code first). Empty: the card offers the enquiry form instead. */
  whatsapp: string;
  resortName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const border = {
  background:
    "linear-gradient(var(--color-kr-ivory), var(--color-kr-ivory)) padding-box, linear-gradient(135deg, var(--color-kr-lilac), var(--color-kr-secondary)) border-box",
  border: "1.5px solid transparent",
} as const;

/**
 * The WhatsApp enquiry button: always on screen, bottom right, on every public page.
 * A soft ring pulses behind it and its icon changes by sliding up and fading (WhatsApp, then "check dates"); opening
 * the card slides in a close icon. The card has the resort's welcome, a short description and a "Chat on WhatsApp"
 * button with a ready-made room availability message. With no number saved it offers the enquiry form instead.
 */
export function WhatsappEnquiryButton({ whatsapp, resortName, open, onOpenChange }: Props) {
  const hasWhatsapp = whatsapp.length > 0;
  const pathname = usePathname();
  const [shown, setShown] = useState(false);
  const [frame, setFrame] = useState(0);
  const panelId = useId();
  const titleId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const cta = useRef<HTMLAnchorElement>(null);

  // Fade in on the next frame (the server HTML and first paint are hidden, so nothing can mismatch).
  useEffect(() => {
    const t = setTimeout(() => setShown(true), 60);
    return () => clearTimeout(t);
  }, []);

  // Change the icon every few seconds while the card is closed, unless the visitor prefers less motion.
  useEffect(() => {
    if (open || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setFrame((f) => (f + 1) % 2), CYCLE_MS);
    return () => clearInterval(id);
  }, [open]);

  // While the card is open: Escape and a click outside close it; focus moves in, and back to the button on close.
  useEffect(() => {
    if (!open) return;
    const focusTimer = setTimeout(() => cta.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      onOpenChange(false);
      button.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !button.current?.contains(t)) onOpenChange(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open, onOpenChange]);

  const active = open ? 2 : frame;
  const layers = [
    <WhatsappLogoIcon key="wa" weight="fill" className="size-8 text-[#25D366]" aria-hidden="true" />,
    <CalendarCheckIcon key="cal" weight="duotone" className="size-7 text-kr-primary" aria-hidden="true" />,
    <XIcon key="x" weight="bold" className="size-5 text-kr-charcoal" aria-hidden="true" />,
  ];

  const message = `Hello ${resortName}, I would like to check room availability for my stay. Could you tell me which rooms are free and the rates?`;
  const href = hasWhatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}` : "/#contact";
  const cardClass = "fixed right-4 bottom-44 z-50 w-[min(22rem,calc(100vw-2rem))] rounded-card border border-kr-sand bg-kr-ivory p-6 text-kr-charcoal shadow-2xl shadow-kr-charcoal/20 transition-all duration-300 ease-out md:right-6 lg:bottom-24";

  return (
    <>
      <div
        ref={panel}
        id={panelId}
        role="dialog"
        aria-labelledby={titleId}
        aria-hidden={!open}
        inert={!open}
        className={`${cardClass} ${open ? "visible translate-y-0 opacity-100" : "invisible pointer-events-none translate-y-2 opacity-0"}`}
      >
        <button
          type="button"
          onClick={() => {
            onOpenChange(false);
            button.current?.focus();
          }}
          aria-label="Close enquiry"
          className="absolute top-3 right-3 grid size-8 place-items-center rounded-full text-kr-charcoal/70 transition-colors hover:bg-kr-lilac/50"
        >
          <XIcon className="size-4" aria-hidden="true" />
        </button>
        <p className="eyebrow text-kr-secondary">Kovalam, Kerala</p>
        <p id={titleId} className="wordmark mt-2 text-xl leading-tight">{resortName}</p>
        <p className="mt-4 font-kr-label text-sm font-medium">Welcome. How can we help?</p>
        <p className="mt-2 font-kr-label text-[13px] leading-[1.7] font-light text-kr-charcoal/80">
          Ask us about room availability, rates or anything about your stay.{" "}
          {hasWhatsapp ? "We usually reply on WhatsApp within a few hours." : "Send us a few details and we will get back to you."}
        </p>
        <Link
          ref={cta}
          href={href}
          {...(hasWhatsapp ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          onClick={(e) => {
            onOpenChange(false);
            if (hasWhatsapp || pathname !== "/") return;
            // Already on the home page with the same address: Next.js would not scroll, so do it here.
            const form = document.getElementById("contact");
            if (!form) return;
            e.preventDefault();
            form.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
          }}
          className="mt-5 inline-flex w-full items-center justify-center gap-2.5 rounded-full bg-kr-forest px-6 py-3.5 text-[11px] font-medium tracking-[0.2em] text-kr-ivory uppercase transition-colors hover:bg-kr-charcoal focus-visible:ring-4 focus-visible:ring-kr-primary/30 focus-visible:outline-none"
        >
          {hasWhatsapp ? <WhatsappLogoIcon weight="fill" className="size-5" aria-hidden="true" /> : <EnvelopeSimpleIcon className="size-5" aria-hidden="true" />}
          {hasWhatsapp ? "Chat on WhatsApp" : "Send an enquiry"}
          {hasWhatsapp ? <span className="sr-only"> (opens in a new tab)</span> : null}
        </Link>
      </div>

      <button
        ref={button}
        type="button"
        aria-label={open ? "Close enquiry" : hasWhatsapp ? "Enquire on WhatsApp" : "Send an enquiry"}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => onOpenChange(!open)}
        className={`fixed right-4 bottom-24 z-40 size-14 cursor-pointer rounded-full p-0 transition-all duration-500 ease-out hover:scale-105 focus-visible:ring-4 focus-visible:ring-[#25D366]/40 focus-visible:outline-none md:right-6 lg:bottom-6 motion-reduce:hover:scale-100 ${
          shown ? "translate-y-0 scale-100 opacity-100" : "translate-y-2 scale-90 opacity-0"
        }`}
      >
        <span aria-hidden="true" className={`gm-pulse-ring absolute inset-0 rounded-full bg-[#25D366]/35 ${open ? "invisible" : ""}`} />
        <span
          className="relative z-[1] block size-full overflow-hidden rounded-full shadow-[0_10px_26px_rgba(43,31,61,0.22)]"
          style={border}
        >
          {layers.map((icon, i) => (
            <span
              key={i}
              aria-hidden="true"
              className={`absolute inset-0 flex items-center justify-center transition-all duration-500 ease-out motion-reduce:translate-y-0 motion-reduce:transition-opacity ${
                i === active ? "translate-y-0 opacity-100" : i < active ? "-translate-y-14 opacity-0" : "translate-y-14 opacity-0"
              }`}
            >
              {icon}
            </span>
          ))}
        </span>
      </button>
    </>
  );
}
