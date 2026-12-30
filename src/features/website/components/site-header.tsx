import { EnvelopeSimpleIcon, PhoneIcon, WavesIcon } from "@/shared/ui/icons";
import Link from "next/link";
import { SearchLink } from "@/features/website/components/search-link";
import { BookStayLink } from "@/features/website/components/book-stay-link";
import { Suspense } from "react";
import { HeaderAccount } from "@/features/auth/components/header-account";
import { HeaderLogin, HeaderLoginFallback } from "@/features/auth/components/header-login";
import { getNavPages, getPublicSettings } from "@/features/cms/services/public-cms.service";
import { sectionIcon } from "@/features/website/lib/section-icons";
import { BedIcon, CalendarCheckIcon, ReceiptIcon } from "@/shared/ui/icons";
import { HeaderScroll } from "./header-scroll";
import { MenuDrawer } from "./menu-drawer";

const SECTIONS: [string, string][] = [["Home", "/#home"], ["About", "/#about"], ["Accommodation", "/#accommodation"], ["Experiences", "/#experiences"], ["Dining", "/#dining"], ["Occasions", "/#occasions"], ["Gallery", "/#gallery"], ["Resort policy", "/#resort-policy"], ["Contact", "/#contact"]];

export async function SiteHeader() {
  const [settings, nav] = await Promise.all([getPublicSettings(), getNavPages()]);
  const extra = nav.filter((p) => p.slug !== "home" && p.slug !== "about" && p.slug !== "contact");
  const drawer = (
    <MenuDrawer>
      <nav aria-label="Main" className="flex flex-col gap-5 font-kr-wordmark text-3xl">
        {SECTIONS.map(([label, href]) => {
          const Icon = sectionIcon(href);
          return (
            <SearchLink key={href} href={href} className="flex items-center gap-4">
              {Icon ? <Icon weight="light" className="size-6 shrink-0 text-kr-lilac" aria-hidden="true" /> : null}
              {label}
            </SearchLink>
          );
        })}
        {extra.map((p) => (
          <Link key={p.slug} href={`/${p.slug}`} className="flex items-center gap-4"><span className="size-6 shrink-0" aria-hidden="true" />{p.title}</Link>
        ))}
      </nav>
      <div className="eyebrow flex flex-col gap-4 border-t border-white/20 pt-6">
        <Link href="/rooms" className="flex items-center gap-3"><BedIcon weight="duotone" className="size-5 shrink-0" aria-hidden="true" />All rooms & rates</Link>
        <SearchLink href="/#accommodation" className="flex items-center gap-3"><CalendarCheckIcon weight="duotone" className="size-5 shrink-0" aria-hidden="true" />Book a stay</SearchLink>
        <Link href="/my-bookings" className="flex items-center gap-3"><ReceiptIcon weight="duotone" className="size-5 shrink-0" aria-hidden="true" />My bookings & payment status</Link>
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
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 py-4 sm:grid-cols-[1fr_auto_1fr] sm:gap-4 xl:py-3">
          <div className="flex items-center gap-8 justify-self-start">
            <div data-menu-drawer>{drawer}</div>
            <div className="eyebrow hidden items-center gap-8 xl:flex">
              {settings.phone ? (
                <a href={`tel:${settings.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-3"><PhoneIcon className="size-4" aria-hidden="true" />{settings.phone}</a>
              ) : null}
              {settings.email ? (
                <a href={`mailto:${settings.email}`} className="inline-flex items-center gap-3"><EnvelopeSimpleIcon className="size-4" aria-hidden="true" />Enquire</a>
              ) : null}
            </div>
          </div>
          <SearchLink href="/" className="flex min-w-0 flex-col items-center gap-1 justify-self-center text-center">
            <WavesIcon weight="light" className="size-4 opacity-80 xl:size-5" aria-hidden="true" />
            <span className="wordmark text-sm leading-none max-[399px]:tracking-[0.15em]! max-[339px]:text-[0.6875rem] max-[339px]:tracking-[0.08em]! min-[400px]:text-base sm:text-lg md:text-xl xl:text-2xl xl:tracking-[0.25em]!">{settings.resort_name || "Gomugham"}</span>
            <span className="eyebrow mt-1 hidden text-[0.625rem] opacity-80 xl:block">Kovalam · Kerala</span>
          </SearchLink>
          <div className="flex items-center gap-1 justify-self-end sm:gap-3">
            <Suspense fallback={<HeaderLoginFallback />}>
              <HeaderLogin />
            </Suspense>
            <BookStayLink data-book-cta className="eyebrow inline-flex min-h-10 items-center rounded-full border border-current px-3 max-[339px]:px-2 max-[339px]:tracking-[0.08em]! text-[0.625rem] whitespace-nowrap transition-colors hover:bg-white/15 sm:min-h-11 sm:px-4 sm:text-[0.6875rem] md:px-6 xl:min-h-11 xl:px-8">
              Book a stay
            </BookStayLink>
          </div>
        </div>
        <nav aria-label="Main" data-desktop-nav className="hidden items-center justify-center gap-8 border-t border-current/20 2xl:gap-12">
          {SECTIONS.map(([label, href]) => (
            <SearchLink key={href} href={href} className="eyebrow whitespace-nowrap py-3 tracking-[0.2em]! opacity-90 transition-opacity hover:opacity-100">{label}</SearchLink>
          ))}
          {extra.map((p) => (
            <Link key={p.slug} href={`/${p.slug}`} className="eyebrow whitespace-nowrap py-3 tracking-[0.2em]! opacity-90 transition-opacity hover:opacity-100">{p.title}</Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
