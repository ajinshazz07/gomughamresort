import Link from "next/link";
import { Suspense } from "react";
import { HeaderAccount } from "@/features/auth/components/header-account";
import { getNavPages, getPublicSettings } from "@/features/cms/services/public-cms.service";

export async function SiteHeader() {
  const [settings, nav] = await Promise.all([getPublicSettings(), getNavPages()]);
  return (
    <header className="border-b">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-4">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          {settings.resort_name || "Kovalam Resort"}
        </Link>
        <nav aria-label="Main" className="flex flex-1 flex-wrap items-center gap-x-5 gap-y-1 text-sm">
          {nav.map((p) => (
            <Link key={p.slug} href={`/${p.slug}`} className="text-muted-foreground hover:text-foreground">
              {p.title}
            </Link>
          ))}
        </nav>
        <Link href="/book" className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground">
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
