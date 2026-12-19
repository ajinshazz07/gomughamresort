import { Waves } from "lucide-react";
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
  return (
    <header data-site-header className="sticky top-0 z-30 border-b border-kr-outline-variant bg-kr-surface/95 font-kr-body text-kr-on-surface">
      {settings.phone ? (
        <div className="eyebrow mx-auto hidden max-w-[1200px] items-center justify-end gap-6 px-6 pt-3 text-[0.625rem] opacity-80 md:flex">
          <a href={`tel:${settings.phone.replace(/[^\d+]/g, "")}`}>{settings.phone}</a>
          {settings.email ? <a href={`mailto:${settings.email}`}>Enquire</a> : null}
        </div>
      ) : null}
      <HeaderScroll />
      <div className="mx-auto grid max-w-[1200px] grid-cols-[auto_1fr_auto] items-center gap-2 sm:grid-cols-[1fr_auto_1fr] xl:max-w-[1600px] xl:grid-cols-[auto_1fr_auto_auto] xl:gap-8 px-4 py-4 sm:gap-4 md:px-6">
        <div className="justify-self-start xl:order-last xl:justify-self-end">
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
        </div>
        <Link href="/" className="flex min-w-0 flex-col items-center gap-1 justify-self-center text-center xl:order-first xl:items-start xl:justify-self-start xl:text-left">
          <Waves className="size-4 opacity-80" aria-hidden="true" />
          <span className="wordmark text-sm leading-none max-[399px]:tracking-[0.15em]! min-[400px]:text-base sm:text-lg md:text-xl">{settings.resort_name || "Gomugham"}</span>
        </Link>
        <nav aria-label="Main" className="hidden items-center justify-center gap-7 xl:flex 2xl:gap-10">
          {SECTIONS.map(([label, href]) => (
            <Link key={href} href={href} className="eyebrow whitespace-nowrap py-2 tracking-[0.2em]! opacity-90 transition-opacity hover:opacity-100">{label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-1 justify-self-end sm:gap-3">
          <Suspense fallback={<HeaderLoginFallback />}>
            <HeaderLogin />
          </Suspense>
          <Link href="/book" className="eyebrow inline-flex min-h-10 items-center border border-current px-3 text-[0.625rem] whitespace-nowrap transition-colors hover:bg-white/15 sm:min-h-11 sm:px-4 sm:text-[0.6875rem] md:px-6">
            Book a stay
          </Link>
        </div>
      </div>
    </header>
  );
}
