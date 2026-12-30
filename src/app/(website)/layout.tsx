import { Analytics } from "@/features/analytics/components/analytics";
import { SiteFooter } from "@/features/website/components/site-footer";
import { SiteHeader } from "@/features/website/components/site-header";
import { WhatsappFab } from "@/features/website/components/whatsapp-fab";
import { websiteFontClasses } from "@/features/website/lib/website-fonts";
import { Providers } from "./providers";

export default function WebsiteLayout({ children }: LayoutProps<"/">) {
  return (
    <div className={`${websiteFontClasses} gm-theme flex min-h-full flex-1 flex-col`}>
      <SiteHeader />
      <Providers>
        <main className="flex-1">{children}</main>
      </Providers>
      <SiteFooter />
      <WhatsappFab />
      <Analytics />
    </div>
  );
}
