import { z } from "zod";
import { slugSchema } from "@/features/cms/lib/page-meta";
import { MEAL_PLANS } from "@/features/rooms/lib/meal-plans";
import { daysBetween, parseIsoDate } from "@/shared/lib/date-range";
import { rupeesToMinor } from "@/shared/lib/money";

const int = (min: number, max: number, label: string) =>
  z.coerce.number({ error: `Enter ${label}.` }).int(`Enter a whole number for ${label}.`)
    .min(min, `${label[0].toUpperCase()}${label.slice(1)} must be at least ${min}.`)
    .max(max, `${label[0].toUpperCase()}${label.slice(1)} must be at most ${max}.`);

/** An optional whole number from a form: "", null and undefined mean "not given". */
const optionalInt = (min: number, max: number, label: string) =>
  z.preprocess((v) => (v === "" || v === null ? undefined : v), int(min, max, label).optional());

export const isoDateSchema = z.string().refine((s) => parseIsoDate(s) !== null, "Enter a date like 2027-01-31.");

export const roomTypeSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a name.").max(80, "Use at most 80 characters."),
    slug: slugSchema,
    description: z.string().trim().max(2000, "Use at most 2000 characters."),
    maxAdults: int(1, 10, "adults"),
    maxChildren: int(0, 10, "children"),
    maxOccupancy: int(1, 12, "maximum guests"),
    amenities: z
      .array(z.string())
      .transform((a) => a.map((x) => x.trim()).filter(Boolean))
      .pipe(z.array(z.string().max(40, "Keep each amenity to 40 characters.")).max(30, "Use at most 30 amenities.")),
    imageIds: z.array(z.guid()).max(12, "Use at most 12 photos."),
    sortOrder: int(0, 999, "the order"),
    active: z.boolean(),
  })
  .refine((v) => v.maxOccupancy >= v.maxAdults && v.maxOccupancy <= v.maxAdults + v.maxChildren, {
    message: "Maximum guests must be between the adult limit and adults + children.",
    path: ["maxOccupancy"],
  });
export type RoomTypeInput = z.infer<typeof roomTypeSchema>;

export const ROOM_STATUSES = ["clean", "dirty", "out_of_order", "retired"] as const;
export type RoomStatus = (typeof ROOM_STATUSES)[number];
export const ROOM_STATUS_LABELS: Record<RoomStatus, string> = {
  clean: "Clean", dirty: "Dirty", out_of_order: "Out of order", retired: "Retired",
};
export const roomStatusSchema = z.enum(ROOM_STATUSES);

export const roomSchema = z.object({
  roomTypeId: z.guid("Choose a room type."),
  roomNumber: z.string().trim().min(1, "Enter a room number.").max(10, "Use at most 10 characters."),
  floor: z.string().trim().max(20, "Use at most 20 characters."),
  notes: z.string().trim().max(500, "Use at most 500 characters."),
});
export type RoomInput = z.infer<typeof roomSchema>;

export const ratePlanSchema = z.object({
  roomTypeId: z.guid("Choose a room type."),
  name: z.string().trim().min(1, "Enter a name.").max(60, "Use at most 60 characters."),
  mealPlan: z.enum(MEAL_PLANS),
  cancellationPolicy: z.string().trim().max(1000, "Use at most 1000 characters."),
  sortOrder: int(0, 999, "the order"),
  active: z.boolean(),
});
export type RatePlanInput = z.infer<typeof ratePlanSchema>;

const triState = z.enum(["unchanged", "yes", "no"]).default("unchanged");
const weekdays = z.array(z.number().int().min(1).max(7)).min(1, "Choose at least one weekday.");

function checkRange(v: { from: string; to: string }, ctx: z.RefinementCtx) {
  const span = daysBetween(v.from, v.to);
  if (span < 0) ctx.addIssue({ code: "custom", path: ["to"], message: "The end date must be on or after the start date." });
  else if (span > 365) ctx.addIssue({ code: "custom", path: ["to"], message: "Choose at most 366 days at a time." });
}

export const bulkRateSchema = z
  .object({
    ratePlanId: z.guid("Choose a rate plan."),
    from: isoDateSchema,
    to: isoDateSchema,
    weekdays,
    price: z
      .string()
      .optional()
      .transform((s) => (s?.trim() ? s.trim() : undefined))
      .refine((s) => s === undefined || rupeesToMinor(s) !== null, "Enter a price in rupees, like 6500.")
      .refine((s) => s === undefined || (rupeesToMinor(s)! >= 100 && rupeesToMinor(s)! <= 100_000_000), "Enter a price between ₹1 and ₹10,00,000."),
    minStay: optionalInt(1, 30, "the minimum stay"),
    closedToArrival: triState,
    stopSell: triState,
  })
  .superRefine((v, ctx) => {
    checkRange(v, ctx);
    if (v.price === undefined && v.minStay === undefined && v.closedToArrival === "unchanged" && v.stopSell === "unchanged") {
      ctx.addIssue({ code: "custom", path: ["price"], message: "Choose something to change." });
    }
  });
// No transform: the client sends the parsed values and the server parses them again, so parsing must be idempotent.
export type BulkRateInput = z.input<typeof bulkRateSchema>;
export type BulkRateChange = z.output<typeof bulkRateSchema>;

/** The new price in paise, or undefined when the price is left unchanged. */
export function bulkRatePriceMinor(v: BulkRateChange): number | undefined {
  return v.price === undefined ? undefined : (rupeesToMinor(v.price) ?? undefined);
}

export const bulkInventorySchema = z
  .object({
    roomTypeId: z.guid("Choose a room type."),
    from: isoDateSchema,
    to: isoDateSchema,
    weekdays,
    totalRooms: z.union([z.literal("default"), optionalInt(0, 999, "total rooms")]).optional(),
    outOfOrder: optionalInt(0, 999, "rooms out of order"),
    manualAdjustment: optionalInt(-50, 50, "the adjustment"),
  })
  .superRefine((v, ctx) => {
    checkRange(v, ctx);
    if (v.totalRooms === undefined && v.outOfOrder === undefined && v.manualAdjustment === undefined) {
      ctx.addIssue({ code: "custom", path: ["totalRooms"], message: "Choose something to change." });
    }
  });
export type BulkInventoryInput = z.input<typeof bulkInventorySchema>;
export type BulkInventoryChange = z.output<typeof bulkInventorySchema>;

export const availabilityQuerySchema = z.object({
  checkIn: isoDateSchema,
  checkOut: isoDateSchema,
  adults: int(1, 20, "adults"),
  children: z.preprocess((v) => (v === undefined || v === "" ? 0 : v), int(0, 20, "children")),
  rooms: z.preprocess((v) => (v === undefined || v === "" ? 1 : v), int(1, 5, "rooms")),
});
export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;
