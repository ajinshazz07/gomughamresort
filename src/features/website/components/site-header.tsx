import { Waves } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { HeaderAccount } from "@/features/auth/components/header-account";
import { getNavPages, getPublicSettings } from "@/features/cms/services/public-cms.service";

export async function SiteHeader() {
  const [settings, nav] = await Promise.all([getPublicSettings(), getNavPages()]);
  return (
    <header className="sticky top-0 z-30 border-b border-kr-outline-variant bg-kr-surface/95 font-kr-body">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 md:px-6">
        <Link href="/" className="flex items-center gap-2 text-base font-semibold text-kr-on-surface transition-colors hover:text-kr-primary">
          <Waves className="size-[22px] text-kr-primary" aria-hidden="true" />
          {settings.resort_name || "Kovalam Resort"}
        </Link>
        <nav aria-label="Main" className="flex flex-1 flex-wrap items-center gap-x-5 gap-y-1 text-sm">
          {nav.map((p) => (
            <Link key={p.slug} href={`/${p.slug}`} className="font-medium text-kr-on-surface-variant transition-colors hover:text-kr-on-surface">
              {p.title}
            </Link>
          ))}
        </nav>
        <Link href="/book" className="inline-flex min-h-10 items-center rounded-md bg-kr-primary px-4 text-sm font-medium text-white transition-colors hover:bg-kr-primary-container">
          Book
        </Link>
        <Suspense
          fallback={
            <Link href="/login" className="text-sm font-medium">
              Login
            </Link>
          }
        >
          <HeaderAccount />
        </Suspense>
      </div>
    </header>
  );
}
