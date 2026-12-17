import { z } from "zod";
import { safeRedirectPath } from "@/shared/lib/safe-redirect";

export const SECTION_TYPES = ["hero", "text", "image", "gallery", "faq", "cta", "facilities", "room_cards"] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

export const SECTION_LABELS: Record<SectionType, string> = {
  hero: "Hero banner",
  text: "Text",
  image: "Image",
  gallery: "Gallery",
  faq: "FAQ",
  cta: "Call to action",
  facilities: "Facilities list",
  room_cards: "Room cards",
};

const HREF_MESSAGE = "Use a page path like /contact, or an https://, mailto: or tel: link.";

function isSafeHref(v: string): boolean {
  if (v.startsWith("/")) return safeRedirectPath(v) === v;
  if (/^(mailto|tel):[^\s]+$/i.test(v)) return true;
  if (!v.startsWith("https://")) return false;
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
}

export const safeHrefSchema = z.string().trim().max(500).refine(isSafeHref, HREF_MESSAGE);

/** Optional text: empty strings from forms become undefined. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters.`)
    .optional()
    .transform((v) => (v ? v : undefined));
const requiredText = (max: number, label: string) =>
  z.string().trim().min(1, `${label} is required.`).max(max, `Use at most ${max} characters.`);
const imageId = z.guid("Choose an image.");

const heroSchema = z
  .object({
    heading: requiredText(120, "Heading"),
    subheading: optionalText(240),
    // A small line of capital letters under the supporting text, in the cinematic hero.
    eyebrow: optionalText(120),
    imageId: imageId.optional().or(z.literal("").transform(() => undefined)),
    ctaLabel: optionalText(40),
    ctaHref: z.union([z.literal("").transform(() => undefined), safeHrefSchema]).optional(),
    // "waves" lays a soft animated sea (Three.js) over the photo, or fills the banner when there is no photo.
    // "zoom" is the full-screen cinematic hero: the photo slowly zooms, the name is a wide-spaced wordmark and a booking bar sits at the bottom.
    animation: z.enum(["none", "waves", "zoom"]).default("none"),
    // The dark green fade laid over the background photo so the text stays readable.
    fadeStrength: z.enum(["light", "medium", "strong"]).default("medium"),
    fadeDirection: z.enum(["left", "bottom"]).default("left"),
  })
  .refine((v) => Boolean(v.ctaLabel) === Boolean(v.ctaHref), {
    message: "Fill in both the button text and the button link, or neither.",
    path: ["ctaHref"],
  });

export const sectionSchemas = {
  hero: heroSchema,
  text: z.object({ heading: optionalText(120), body: requiredText(5000, "Text") }),
  image: z.object({ imageId, caption: optionalText(200) }),
  gallery: z.object({
    heading: optionalText(120),
    imageIds: z.array(imageId).min(1, "Add at least one image.").max(48, "Use at most 48 images."),
  }),
  faq: z.object({
    heading: optionalText(120),
    items: z
      .array(z.object({ question: requiredText(200, "Question"), answer: requiredText(2000, "Answer") }))
      .min(1, "Add at least one question.")
      .max(50, "Use at most 50 questions."),
  }),
  cta: z.object({
    heading: requiredText(120, "Heading"),
    body: optionalText(500),
    buttonLabel: requiredText(40, "Button text"),
    buttonHref: safeHrefSchema,
  }),
  facilities: z.object({ heading: optionalText(120) }),
  room_cards: z.object({
    heading: optionalText(120),
    // Empty = every active room type. Hidden types are skipped when the page is shown.
    roomTypeIds: z.array(z.guid()).max(12, "Choose at most 12 room types."),
  }),
} satisfies Record<SectionType, z.ZodType>;

export type SectionContent<T extends SectionType> = z.output<(typeof sectionSchemas)[T]>;

export function defaultSectionContent(type: SectionType): Record<string, unknown> {
  switch (type) {
    case "hero":
      return { heading: "Welcome to Gomugham" };
    case "text":
      return { body: "" };
    case "image":
      return {};
    case "gallery":
      return { imageIds: [] };
    case "faq":
      return { items: [{ question: "", answer: "" }] };
    case "cta":
      return { heading: "", buttonLabel: "", buttonHref: "/" };
    case "facilities":
      return { heading: "Facilities" };
    case "room_cards":
      return { heading: "Our rooms", roomTypeIds: [] };
  }
}

export function parseSectionContent(
  type: SectionType,
  content: unknown,
): { ok: true; data: Record<string, unknown> } | { ok: false; errors: string[] } {
  const result = sectionSchemas[type].safeParse(content);
  if (result.success) return { ok: true, data: result.data as Record<string, unknown> };
  return { ok: false, errors: [...new Set(result.error.issues.map((i) => i.message))] };
}
