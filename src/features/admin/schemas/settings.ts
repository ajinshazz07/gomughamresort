import { z } from "zod";

export const SETTING_KEYS = [
  "resort_name", "tagline", "phone", "whatsapp", "email", "address",
  "check_in_time", "check_out_time", "google_maps_url", "instagram_url", "facebook_url",
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

export const SETTING_LABELS: Record<SettingKey, string> = {
  resort_name: "Resort name",
  tagline: "Tagline",
  phone: "Phone",
  whatsapp: "WhatsApp number",
  email: "Email",
  address: "Address",
  check_in_time: "Check-in time",
  check_out_time: "Check-out time",
  google_maps_url: "Google Maps link",
  instagram_url: "Instagram link",
  facebook_url: "Facebook link",
};

const text = z.string().trim().max(500, "Use at most 500 characters.");
const orEmpty = (schema: z.ZodType<string>) => z.union([z.literal(""), schema]).optional();
const phone = text.regex(/^\+?[0-9][0-9 -]{6,18}$/, "Enter a valid phone number.");
const time = text.regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour time, like 14:00.");
const httpsUrl = text.regex(/^https:\/\/\S+$/, "Use a full https:// link.");

export const settingsSchema = z.object({
  resort_name: text.min(1, "Enter the resort name.").optional(),
  tagline: orEmpty(text),
  phone: orEmpty(phone),
  whatsapp: orEmpty(phone),
  email: orEmpty(text.pipe(z.email("Enter a valid email address."))),
  address: orEmpty(text),
  check_in_time: orEmpty(time),
  check_out_time: orEmpty(time),
  google_maps_url: orEmpty(httpsUrl),
  instagram_url: orEmpty(httpsUrl),
  facebook_url: orEmpty(httpsUrl),
});
export type SettingsInput = z.input<typeof settingsSchema>;
