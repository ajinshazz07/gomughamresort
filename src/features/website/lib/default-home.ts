import type { PublishedContent } from "@/features/cms/lib/publish";
import type { MediaItem } from "@/shared/lib/media-url";

/** Shown until an editor publishes a page with the address "home". Same shape as a published page, so it renders through the same sections. */
export const HERO_FALLBACK: MediaItem = {
  id: "fallback-home-hero",
  url: "/assets/images/herobg.jpg",
  alt: "Thatched villas over a turquoise lagoon",
  width: null,
  height: null,
};

export const DEFAULT_HOME: PublishedContent = {
  version: 1,
  title: "Home",
  seo: { title: "Kovalam Resort", description: "A quiet beachside resort in Kovalam, Kerala.", canonicalUrl: null, ogImageId: null, noIndex: false },
  nav: { show: false, order: 0 },
  sections: [
    {
      id: "default-hero",
      type: "hero",
      content: { heading: "Wake up to the Arabian Sea", subheading: "A quiet beachside resort in Kovalam, Kerala.", imageId: HERO_FALLBACK.id, ctaLabel: "Check availability", ctaHref: "/book", animation: "none", fadeStrength: "medium", fadeDirection: "left" },
    },
    { id: "default-stay", type: "text", content: { heading: "Stay with us", body: "Sea-view rooms, Kerala breakfast and the lighthouse beach a short walk away." } },
    { id: "default-rooms", type: "room_cards", content: { heading: "Our rooms", roomTypeIds: [] } },
    { id: "default-trip", type: "cta", content: { heading: "Planning a trip?", body: "Ask us about dates and rooms.", buttonLabel: "Contact us", buttonHref: "/contact" } },
  ],
};
