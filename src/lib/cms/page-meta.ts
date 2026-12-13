import { z } from "zod";

export const RESERVED_SLUGS = [
  "admin", "api", "auth", "login", "register", "forgot-password", "reset-password",
  "my-bookings", "rooms", "book", "sitemap.xml", "robots.txt",
] as const;

export const slugSchema = z
  .string()
  .trim()
  .min(1, "Enter an address.")
  .max(60, "Use at most 60 characters.")
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens, like about-us.")
  .refine((s) => !(RESERVED_SLUGS as readonly string[]).includes(s), "That address is reserved. Choose another.");

export function slugify(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

const optional = (max: number) =>
  z.string().trim().max(max, `Use at most ${max} characters.`).optional().transform((v) => v || null);

export const pageMetaSchema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(120, "Use at most 120 characters."),
  slug: slugSchema,
  seoTitle: optional(70),
  seoDescription: optional(160),
  canonicalUrl: z
    .union([z.literal(""), z.url({ protocol: /^https$/, error: "Use a full https:// address." })])
    .optional()
    .transform((v) => v || null),
  ogImageId: z.union([z.literal(""), z.guid()]).optional().transform((v) => v || null),
  noIndex: z.boolean(),
  showInNav: z.boolean(),
  navOrder: z.coerce.number().int().min(0).max(99),
});

export type PageMetaInput = z.input<typeof pageMetaSchema>;
export type PageMeta = z.output<typeof pageMetaSchema>;

export const newPageSchema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(120, "Use at most 120 characters."),
  slug: slugSchema,
});
export type NewPageInput = z.input<typeof newPageSchema>;
