import { z } from "zod";
import type { EnquiryInput } from "@/features/contact/schemas/enquiry";
import type { OccasionField, OccasionPage } from "./content";

export type OccasionValues = Record<string, string>;

const PHONE = /^\+?[0-9][0-9 -]{6,18}$/;
const OWN_COLUMNS = ["name", "phone", "email", "checkIn", "checkOut"];

function fieldSchema(f: OccasionField) {
  const max = f.type === "textarea" ? 1000 : f.type === "email" ? 254 : 120;
  let s: z.ZodType<string, string> = z.string().trim().max(max, `Use at most ${max} characters.`);
  if (f.required) s = s.refine((v) => v !== "", "Fill in this field.");
  if (f.type === "tel") s = s.refine((v) => v === "" || PHONE.test(v), "Enter a valid phone number.");
  if (f.type === "email") s = s.refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address.");
  if (f.type === "number") s = s.refine((v) => v === "" || /^[1-9][0-9]{0,8}$/.test(v), "Enter a whole number.");
  return s;
}

export function occasionSchema(fields: OccasionField[]) {
  const shape: Record<string, z.ZodType<string, string>> = { website: z.string() };
  for (const f of fields) shape[f.key] = fieldSchema(f);
  return z.object(shape).superRefine((v, ctx) => {
    if (v.checkIn && v.checkOut && v.checkOut <= v.checkIn) ctx.addIssue({ code: "custom", path: ["checkOut"], message: "Check-out must be after check-in." });
  });
}

/**
 * The answers as an ordinary enquiry. The guest count goes into the message, because the enquiry's own
 * column stops at 30 and a wedding can be far larger.
 */
export function toEnquiry(page: OccasionPage, v: OccasionValues): EnquiryInput {
  const lines = page.fields.filter((f) => !OWN_COLUMNS.includes(f.key) && v[f.key]).map((f) => `${f.label}: ${v[f.key]}`);
  return {
    name: v.name,
    phone: v.phone,
    email: v.email ?? "",
    checkIn: v.checkIn ?? "",
    checkOut: v.checkOut ?? "",
    guests: "",
    message: [`${page.title} enquiry`, ...lines].join("\n").slice(0, 2000),
    website: v.website ?? "",
  };
}
