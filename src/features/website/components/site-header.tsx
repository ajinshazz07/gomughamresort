import { Mail, Phone, Waves } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { HeaderAccount } from "@/features/auth/components/header-account";
import { HeaderLogin, HeaderLoginFallback } from "@/features/auth/components/header-login";
import { getNavPages, getPublicSettings } from "@/features/cms/services/public-cms.service";
import { HeaderScroll } from "./header-scroll";
import { MenuDrawer } from "./menu-drawer";

const SECTIONS: [string, string][] = [["Home", "/#home"], ["About", "/#about"], ["Accommodation", "/#accommodation"], ["Experiences", "/#experiences"], ["Dining", "/#dining"], ["Wellness", "/#wellness"], ["Gallery", "/#gallery"], ["Resort policy", "/#resort-policy"], ["Contact", "/#contact"]];

export async function SiteHeader() {
  const [settings, nav] = await Promise.all([getPublicSettings(), getNavPages()]);
  const extra = nav.filter((p) => p.slug !== "home" && p.slug !== "about" && p.slug !== "contact");
  const drawer = (
    <MenuDrawer>
      <nav aria-label="Main" className="flex flex-col gap-5 font-kr-wordmark text-3xl">
        {SECTIONS.map(([label, href]) => (
          <Link key={href} href={href}>{label}</Link>
        ))}
        {extra.map((p) => (
          <Link key={p.slug} href={`/${p.slug}`}>{p.title}</Link>
        ))}
      </nav>
      <div className="eyebrow flex flex-col gap-4 border-t border-white/20 pt-6">
        <Link href="/rooms">All rooms & rates</Link>
        <Link href="/book">Book a stay</Link>
        <Link href="/my-bookings">My bookings & payment status</Link>
        <Suspense fallback={<Link href="/login">Login</Link>}>
          <HeaderAccount />
        </Suspense>
      </div>
    </MenuDrawer>
  );
  return (
    <header data-site-header className="group/h sticky top-0 z-30 border-b border-kr-outline-variant bg-kr-surface/95 font-kr-body text-kr-on-surface">
      <HeaderScroll />
      {settings.phone ? (
        <div className="eyebrow mx-auto hidden max-w-[1200px] items-center justify-end gap-6 px-6 pt-3 text-[0.625rem] opacity-80 md:flex xl:hidden">
          <a href={`tel:${settings.phone.replace(/[^\d+]/g, "")}`}>{settings.phone}</a>
          {settings.email ? <a href={`mailto:${settings.email}`}>Enquire</a> : null}
        </div>
      ) : null}
      <div className="mx-auto max-w-[1200px] px-4 md:px-6 xl:max-w-[1600px] xl:px-12">
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2 py-4 sm:grid-cols-[1fr_auto_1fr] sm:gap-4 xl:py-6 xl:group-data-[scrolled]/h:py-3">
          <div className="justify-self-start">
            <div className="xl:hidden">{drawer}</div>
            <div className="eyebrow hidden items-center gap-8 xl:flex">
              {settings.phone ? (
                <a href={`tel:${settings.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-3"><Phone className="size-4" aria-hidden="true" />{settings.phone}</a>
              ) : null}
              {settings.email ? (
                <a href={`mailto:${settings.email}`} className="inline-flex items-center gap-3"><Mail className="size-4" aria-hidden="true" />Enquire</a>
              ) : null}
            </div>
          </div>
          <Link href="/" className="flex min-w-0 flex-col items-center gap-1 justify-self-center text-center">
            <Waves className="size-4 opacity-80 xl:size-6 xl:group-data-[scrolled]/h:hidden" aria-hidden="true" />
            <span className="wordmark text-sm leading-none max-[399px]:tracking-[0.15em]! min-[400px]:text-base sm:text-lg md:text-xl xl:text-4xl xl:group-data-[scrolled]/h:text-2xl">{settings.resort_name || "Gomugham"}</span>
            <span className="eyebrow mt-2 hidden text-[0.625rem] opacity-80 xl:block xl:group-data-[scrolled]/h:hidden">Kovalam · Kerala</span>
          </Link>
          <div className="flex items-center gap-1 justify-self-end sm:gap-3">
            <Suspense fallback={<HeaderLoginFallback />}>
              <HeaderLogin />
            </Suspense>
            <Link href="/book" data-book-cta className="eyebrow inline-flex min-h-10 items-center border border-current px-3 text-[0.625rem] whitespace-nowrap transition-colors hover:bg-white/15 sm:min-h-11 sm:px-4 sm:text-[0.6875rem] md:px-6 xl:min-h-14 xl:px-10 xl:group-data-[scrolled]/h:min-h-11">
              Book a stay
            </Link>
            <div className="hidden xl:block">{drawer}</div>
          </div>
        </div>
        <nav aria-label="Main" className="hidden items-center justify-center gap-8 border-t border-current/20 xl:flex 2xl:gap-12">
          {SECTIONS.map(([label, href]) => (
            <Link key={href} href={href} className="eyebrow whitespace-nowrap py-5 xl:group-data-[scrolled]/h:py-3.5 tracking-[0.2em]! opacity-90 transition-opacity hover:opacity-100">{label}</Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
