import Link from "next/link";
import { getPublicSettings } from "@/features/cms/services/public-cms.service";

function telHref(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

const LINKS: [string, string][] = [["Home", "/#home"], ["About", "/#about"], ["Accommodation", "/#accommodation"], ["Experiences", "/#experiences"], ["Dining", "/#dining"], ["Wellness", "/#wellness"], ["Gallery", "/#gallery"], ["Resort policy", "/#resort-policy"], ["Contact", "/#contact"]];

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
            {LINKS.map(([t, href]) => (
              <li key={href}><Link href={href} className={link}>{t}</Link></li>
            ))}
          </ul>
        </nav>
        <div className={`space-y-2 ${s.phone || whatsappDigits || s.email || social.length ? "" : "hidden lg:block"}`}>
          {s.phone || whatsappDigits || s.email || social.length ? <p className={label}>Reservations</p> : null}
          {s.phone ? <p><a href={telHref(s.phone)} className={link}>{s.phone}</a></p> : null}
          {whatsappDigits ? <p>WhatsApp: <a href={`https://wa.me/${whatsappDigits}`} target="_blank" rel="noopener noreferrer" className={link}>{s.whatsapp}</a></p> : null}
          {s.email ? <p><a href={`mailto:${s.email}`} className={link}>{s.email}</a></p> : null}
          {social.length ? (
            <p className="flex flex-wrap gap-x-4 gap-y-1 pt-2">
              {social.map((l) => (
                <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className={link}>{l.label}</a>
              ))}
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <p className={label}>Guest information</p>
          {s.check_in_time ? <p className="font-kr-mono tabular-nums">Check-in {s.check_in_time}</p> : null}
          {s.check_out_time ? <p className="font-kr-mono tabular-nums">Check-out {s.check_out_time}</p> : null}
          <p><Link href="/rooms" className={link}>All rooms</Link></p>
          <p><Link href="/book" className={link}>Book a stay</Link></p>
          <p><Link href="/my-bookings" className={link}>My bookings</Link></p>
          <p><Link href="/login" className={link}>Guest login</Link></p>
          <p><Link href="/admin/login" className={`${link} text-kr-ivory/50`}>Staff login</Link></p>
        </div>
      </div>
      <p className="border-t border-white/10 px-4 py-6 text-center text-xs text-kr-ivory/50">© {name}. All rights reserved.</p>
    </footer>
  );
}
