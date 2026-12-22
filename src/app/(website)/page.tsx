import type { Metadata } from "next";
import { getPublicSettings } from "@/features/cms/services/public-cms.service";
import { getSiteImages } from "@/features/cms/services/site-images.service";
import { GallerySection } from "@/features/website/home/gallery-section";
import { HeroSlideshow } from "@/features/website/home/hero-slideshow";
import { SearchUrlSync } from "@/features/website/home/search-url-sync";
import { MobileAvailabilityDock } from "@/features/website/home/mobile-availability-dock";
import { AboutSection, ContactSection, DiningSection, PolicySection, PrinciplesSection, WellnessSection } from "@/features/website/home/home-sections";
import { ExperiencesSection } from "@/features/website/home/experiences-section";
import { SuitesSection } from "@/features/website/home/suites-section";

export const metadata: Metadata = {
  title: { absolute: "Gomugham — An intimate coastal retreat in Kovalam, Kerala" },
  description: "Twelve rooms, cottages and suites by the sea at Kovalam, Kerala. Book direct with the full price shown before you pay.",
};

/** The one-page home design: hero, about, rooms, experiences, dining, wellness, gallery, policy and contact. The text is fixed in code; rooms are live from the booking system. */
export default async function HomePage() {
  const [s, images] = await Promise.all([getPublicSettings(), getSiteImages()]);
  return (
    <>
      <HeroSlideshow images={images} />
      <SearchUrlSync />
      <MobileAvailabilityDock />
      <AboutSection />
      <SuitesSection />
      <ExperiencesSection images={images} />
      <DiningSection images={images} />
      <WellnessSection images={images} />
      <GallerySection images={images} />
      <PrinciplesSection />
      <PolicySection />
      <ContactSection resortName={s.resort_name || "Gomugham"} phone={s.phone} whatsapp={s.whatsapp} email={s.email} address={s.address} checkIn={s.check_in_time} checkOut={s.check_out_time} mapsUrl={s.google_maps_url} />
    </>
  );
}
