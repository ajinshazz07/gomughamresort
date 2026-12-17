import type { PaymentView, RefundView, ReviewReason } from "@/features/payments/services/staff-payments.service";

export const PAYMENT_STATUS_TEXT: Record<PaymentView["status"], string> = {
  created: "Waiting for payment",
  paid: "Paid",
  failed: "Failed",
};

export const REFUND_STATUS_TEXT: Record<RefundView["status"], string> = {
  pending: "Pending",
  processed: "Processed",
  failed: "Failed",
};

export const REVIEW_REASON_TEXT: Record<ReviewReason, string> = {
  late_payment: "Paid after the booking expired: refund it",
  amount_mismatch: "Paid a different amount: check and refund",
};
