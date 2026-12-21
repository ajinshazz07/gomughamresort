import { SiteFooter } from "@/features/website/components/site-footer";
import { SiteHeader } from "@/features/website/components/site-header";
import { WhatsappFab } from "@/features/website/components/whatsapp-fab";
import { websiteFontClasses } from "@/features/website/lib/website-fonts";

export default function WebsiteLayout({ children }: LayoutProps<"/">) {
  return (
    <div className={`${websiteFontClasses} gm-theme flex min-h-full flex-1 flex-col`}>
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
      <WhatsappFab />
    </div>
  );
}
