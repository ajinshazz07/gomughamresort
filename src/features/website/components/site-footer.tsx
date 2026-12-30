import Link from "next/link";
import { SearchLink } from "@/features/website/components/search-link";
import { CookieSettings } from "@/features/analytics/components/analytics";
import { getPublicSettings } from "@/features/cms/services/public-cms.service";
import { sectionIcon } from "@/features/website/lib/section-icons";
import {
  BedIcon, CalendarCheckIcon, ClockIcon, EnvelopeSimpleIcon, FacebookLogoIcon, InstagramLogoIcon, LockKeyIcon, MapPinIcon, PhoneIcon,
  ReceiptIcon, SignInIcon, WhatsappLogoIcon, type Icon,
} from "@/shared/ui/icons";

function telHref(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

const LINKS: [string, string][] = [["Home", "/#home"], ["About", "/#about"], ["Accommodation", "/#accommodation"], ["Experiences", "/#experiences"], ["Dining", "/#dining"], ["Occasions", "/#occasions"], ["Gallery", "/#gallery"], ["Resort policy", "/#resort-policy"], ["Contact", "/#contact"]];

export async function SiteFooter() {
  const s = await getPublicSettings();
  const name = s.resort_name || "Gomugham";
  const social = [
    { label: "Instagram", href: s.instagram_url },
    { label: "Facebook", href: s.facebook_url },
    { label: "Google Maps", href: s.google_maps_url },
  ].filter((l) => l.href);
  const whatsappDigits = s.whatsapp.replace(/\D/g, "");
  const label = "eyebrow mb-4 text-[0.625rem] text-kr-ivory/60";
  const link = "underline-offset-4 hover:underline";
  const row = "flex items-center gap-3";
  const mark = "size-4 shrink-0 text-kr-lilac";
  const socialIcon: Record<string, Icon> = { Instagram: InstagramLogoIcon, Facebook: FacebookLogoIcon, "Google Maps": MapPinIcon };

  return (
    <footer className="mt-auto bg-kr-charcoal font-kr-label text-sm font-light text-kr-ivory/85" aria-label="Contact and resort details">
      <div className="mx-auto grid max-w-[1200px] gap-12 px-4 py-16 md:px-6 lg:grid-cols-[1.2fr_1fr_1fr_1fr]">
        <div className="space-y-3">
          <p className="wordmark text-2xl text-kr-ivory">{name}</p>
          {s.tagline ? <p className="font-kr-wordmark text-lg">{s.tagline}</p> : null}
          {s.address ? <p className="whitespace-pre-line text-kr-ivory/70">{s.address}</p> : null}
        </div>
        <nav aria-label="Footer">
          <p className={label}>The sanctuary</p>
          <ul className="space-y-2">
            {LINKS.map(([t, href]) => {
              const Mark = sectionIcon(href);
              return (
                <li key={href} className={row}>
                  {Mark ? <Mark weight="light" className={mark} aria-hidden="true" /> : null}
                  <SearchLink href={href} className={link}>{t}</SearchLink>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className={`space-y-2 ${s.phone || whatsappDigits || s.email || social.length ? "" : "hidden lg:block"}`}>
          {s.phone || whatsappDigits || s.email || social.length ? <p className={label}>Reservations</p> : null}
          {s.phone ? <p className={row}><PhoneIcon weight="duotone" className={mark} aria-hidden="true" /><a href={telHref(s.phone)} className={link}>{s.phone}</a></p> : null}
          {whatsappDigits ? <p className={row}><WhatsappLogoIcon weight="duotone" className={mark} aria-hidden="true" /><span>WhatsApp: <a href={`https://wa.me/${whatsappDigits}`} target="_blank" rel="noopener noreferrer" className={link}>{s.whatsapp}</a></span></p> : null}
          {s.email ? <p className={row}><EnvelopeSimpleIcon weight="duotone" className={mark} aria-hidden="true" /><a href={`mailto:${s.email}`} className={link}>{s.email}</a></p> : null}
          {social.length ? (
            <p className="flex flex-wrap gap-x-4 gap-y-1 pt-2">
              {social.map((l) => {
                const Mark = socialIcon[l.label];
                return (
                  <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className={`${link} inline-flex items-center gap-2`}>
                    {Mark ? <Mark weight="light" className={mark} aria-hidden="true" /> : null}{l.label}
                  </a>
                );
              })}
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <p className={label}>Guest information</p>
          {s.check_in_time ? <p className={`${row} font-kr-mono tabular-nums`}><ClockIcon weight="duotone" className={mark} aria-hidden="true" />Check-in {s.check_in_time}</p> : null}
          {s.check_out_time ? <p className={`${row} font-kr-mono tabular-nums`}><ClockIcon weight="duotone" className={mark} aria-hidden="true" />Check-out {s.check_out_time}</p> : null}
          <p className={row}><BedIcon weight="duotone" className={mark} aria-hidden="true" /><Link href="/rooms" className={link}>All rooms</Link></p>
          <p className={row}><CalendarCheckIcon weight="duotone" className={mark} aria-hidden="true" /><Link href="/book" className={link}>Book a stay</Link></p>
          <p className={row}><ReceiptIcon weight="duotone" className={mark} aria-hidden="true" /><Link href="/my-bookings" className={link}>My bookings</Link></p>
          <p className={row}><SignInIcon weight="light" className={mark} aria-hidden="true" /><Link href="/login" className={link}>Guest login</Link></p>
          <p className={`${row} text-kr-ivory/50`}><LockKeyIcon weight="light" className="size-4 shrink-0" aria-hidden="true" /><Link href="/admin/login" className={link}>Staff login</Link></p>
        </div>
      </div>
      <p className="border-t border-white/10 px-4 py-6 text-center text-xs text-kr-ivory/50">© {name}. All rights reserved.<CookieSettings className="underline underline-offset-4 hover:text-kr-ivory" /></p>
    </footer>
  );
}
