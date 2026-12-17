import { Waves } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { HeaderAccount } from "@/features/auth/components/header-account";
import { getNavPages, getPublicSettings } from "@/features/cms/services/public-cms.service";
import { MenuDrawer } from "./menu-drawer";

export async function SiteHeader() {
  const [settings, nav] = await Promise.all([getPublicSettings(), getNavPages()]);
  return (
    <header data-site-header className="sticky top-0 z-30 border-b border-kr-outline-variant bg-kr-surface/95 font-kr-body text-kr-on-surface">
      <div className="mx-auto grid max-w-[1200px] grid-cols-[1fr_auto_1fr] items-center gap-4 px-4 py-4 md:px-6">
        <div className="justify-self-start">
          <MenuDrawer>
            <nav aria-label="Main" className="flex flex-col gap-5 font-kr-wordmark text-3xl">
              <Link href="/">Home</Link>
              {nav.filter((p) => p.slug !== "home").map((p) => (
                <Link key={p.slug} href={`/${p.slug}`}>{p.title}</Link>
              ))}
              <Link href="/rooms">Rooms</Link>
            </nav>
            <div className="eyebrow">
              <Suspense fallback={<Link href="/login">Login</Link>}>
                <HeaderAccount />
              </Suspense>
            </div>
          </MenuDrawer>
        </div>
        <Link href="/" className="flex flex-col items-center gap-1 text-center">
          <Waves className="size-4 opacity-80" aria-hidden="true" />
          <span className="wordmark text-lg leading-none md:text-xl">{settings.resort_name || "Gomugham"}</span>
        </Link>
        <Link href="/book" className="eyebrow inline-flex min-h-11 items-center justify-self-end border border-current px-4 transition-colors hover:bg-white/15 md:px-6">
          Book a stay
        </Link>
      </div>
    </header>
  );
}
