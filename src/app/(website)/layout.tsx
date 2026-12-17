import { SiteFooter } from "@/features/website/components/site-footer";
import { SiteHeader } from "@/features/website/components/site-header";

export default function WebsiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </>
  );
}
