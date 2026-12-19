import { DINING, EXPERIENCES, GALLERY, HERO_SLIDES, WELLNESS } from "../home/content";

export type SiteImage = { src: string; alt: string };
/** The photo to show in each slot that an editor has replaced. Slots not listed use the built-in default. */
export type SiteImages = Partial<Record<string, SiteImage>>;

export type ImageSlot = {
  /** Stable id, stored as the setting 'image.<key>'. */
  key: string;
  group: "Hero" | "Experiences" | "Dining" | "Wellness" | "Gallery";
  label: string;
  /** Where it shows and what shape to upload. */
  hint: string;
  fallback: SiteImage;
};

const wide = "Wide photo, 16:9 or similar, at least 1920 px across";
const standard = "Landscape photo, 4:3, at least 1400 px across";

export const IMAGE_SLOTS: readonly ImageSlot[] = [
  ...HERO_SLIDES.map((s, i): ImageSlot => ({ key: `hero.${i + 1}`, group: "Hero", label: `Slide ${i + 1}: ${s.title}`, hint: `Big photo at the top of the home page. ${wide}.`, fallback: { src: s.src, alt: s.alt } })),
  ...EXPERIENCES.items.map((s, i): ImageSlot => ({ key: `experience.${i + 1}`, group: "Experiences", label: s.title, hint: `Shows beside the experience list. ${standard}.`, fallback: { src: s.src, alt: s.alt } })),
  { key: "dining", group: "Dining", label: "Dining photo", hint: `Beside the dining text. ${standard}.`, fallback: { src: DINING.image.src, alt: DINING.image.alt } },
  { key: "wellness", group: "Wellness", label: "Wellness photo", hint: "Beside the treatment list. Tall or square photo, at least 1200 px.", fallback: { src: WELLNESS.image.src, alt: WELLNESS.image.alt } },
  ...GALLERY.map((s, i): ImageSlot => ({ key: `gallery.${i + 1}`, group: "Gallery", label: `Gallery ${i + 1}: ${s.title}`, hint: "Gallery grid and full-screen view. Any shape works; landscape is best, at least 1400 px.", fallback: { src: s.src, alt: s.alt } })),
];

export const IMAGE_SLOT_KEYS = IMAGE_SLOTS.map((s) => s.key);
export const IMAGE_GROUPS = ["Hero", "Experiences", "Dining", "Wellness", "Gallery"] as const;

/** The setting that stores a slot's chosen photo. */
export const slotSetting = (key: string) => `image.${key}`;

/** The photo for a slot: the editor's choice, else the built-in default. */
export function pickImage(images: SiteImages | undefined, key: string, fallback: SiteImage): SiteImage {
  return images?.[key] ?? fallback;
}
