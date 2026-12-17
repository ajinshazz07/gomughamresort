import { z } from "zod";
import { rupeesToMinor } from "@/shared/lib/money";

const MAX_REFUND_MINOR = 1_000_000_000; // ₹1,00,00,000

/** "₹5,000.50" → 500050: the rupee sign and spaces are allowed, the rest is rupeesToMinor's format. */
export function rupeesToPaise(text: string): number | null {
  return rupeesToMinor(text.replace(/[₹\s]/g, ""));
}

/** A refund staff ask for: the amount typed in rupees becomes integer paise. */
export const refundRequestSchema = z.object({
  paymentId: z.guid("Payment not found."),
  amount: z
    .string()
    .transform((text, ctx) => {
      if (text.replace(/[₹,\s]/g, "") === "") {
        ctx.addIssue({ code: "custom", message: "Enter an amount to refund." });
        return z.NEVER;
      }
      const minor = rupeesToPaise(text);
      if (minor === null) {
        ctx.addIssue({ code: "custom", message: "Enter an amount in rupees, with at most 2 decimals." });
        return z.NEVER;
      }
      if (minor === 0) {
        ctx.addIssue({ code: "custom", message: "Enter an amount to refund." });
        return z.NEVER;
      }
      if (minor > MAX_REFUND_MINOR) {
        ctx.addIssue({ code: "custom", message: "That amount is too large." });
        return z.NEVER;
      }
      return minor;
    }),
  reason: z.string().trim().min(3, "Give a reason (3 to 300 characters).").max(300, "Give a reason (3 to 300 characters)."),
}).transform(({ paymentId, amount, reason }) => ({ paymentId, amountMinor: amount, reason }));

export type RefundRequest = z.output<typeof refundRequestSchema>;
