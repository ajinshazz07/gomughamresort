import { EnvelopeSimpleIcon, PhoneIcon, WavesIcon } from "@/shared/ui/icons";
import Link from "next/link";
import { SearchLink } from "@/features/website/components/search-link";
import { BookStayLink } from "@/features/website/components/book-stay-link";
import { Suspense } from "react";
import { HeaderLogin, HeaderLoginFallback } from "@/features/auth/components/header-login";
import { getNavPages, getPublicSettings } from "@/features/cms/services/public-cms.service";
import { HeaderScroll } from "./header-scroll";

const SECTIONS: [string, string][] = [["Home", "/#home"], ["About", "/#about"], ["Accommodation", "/#accommodation"], ["Experiences", "/#experiences"], ["Dining", "/#dining"], ["Occasions", "/#occasions"], ["Gallery", "/#gallery"], ["Resort policy", "/#resort-policy"], ["Contact", "/#contact"]];

export async function SiteHeader() {
  const [settings, nav] = await Promise.all([getPublicSettings(), getNavPages()]);
  const extra = nav.filter((p) => p.slug !== "home" && p.slug !== "about" && p.slug !== "contact");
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
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-4 sm:grid-cols-[1fr_auto_1fr] sm:gap-4 xl:py-3">
          <div className="hidden items-center gap-8 justify-self-start sm:flex">
            <div className="eyebrow hidden items-center gap-8 xl:flex">
              {settings.phone ? (
                <a href={`tel:${settings.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-3"><PhoneIcon className="size-4" aria-hidden="true" />{settings.phone}</a>
              ) : null}
              {settings.email ? (
                <a href={`mailto:${settings.email}`} className="inline-flex items-center gap-3"><EnvelopeSimpleIcon className="size-4" aria-hidden="true" />Enquire</a>
              ) : null}
            </div>
          </div>
          <SearchLink href="/" className="flex min-w-0 flex-col items-center gap-1 justify-self-start text-center sm:justify-self-center">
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
        {/* one row on every screen: where it does not fit, it swipes sideways */}
        <nav aria-label="Main" className="-mx-4 flex items-center gap-6 overflow-x-auto border-t border-current/20 px-4 [scrollbar-width:none] md:-mx-6 md:gap-8 md:px-6 xl:mx-0 xl:justify-center xl:px-0 2xl:gap-12">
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
