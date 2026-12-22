"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/shared/ui/button";
import { FormMessage } from "@/shared/ui/form-message";
import {
  fakePaymentAction, startPaymentAction, verifyPaymentAction, type VerifyPaymentResult,
} from "@/app/(website)/my-bookings/[reference]/pay-actions";

// Razorpay Checkout (https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/). Only what we use.
type CheckoutSuccess = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type CheckoutFailure = { error?: { description?: string } };
type CheckoutOptions = {
  key: string;
  order_id: string;
  amount: number;
  currency: "INR";
  name: string;
  description: string;
  prefill: { name: string; email: string; contact: string };
  handler: (r: CheckoutSuccess) => void;
  modal: { ondismiss: () => void };
};
type Checkout = { open(): void; on(event: "payment.failed", cb: (r: CheckoutFailure) => void): void };
declare global {
  interface Window {
    Razorpay?: new (options: CheckoutOptions) => Checkout;
  }
}

const CHECKOUT_JS = "https://checkout.razorpay.com/v1/checkout.js";
let checkoutScript: Promise<void> | null = null;

/** Loads checkout.js once, on the first click (never on other pages, never for the test provider). */
function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  checkoutScript ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = CHECKOUT_JS;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      checkoutScript = null;
      s.remove();
      reject(new Error("checkout.js failed to load"));
    };
    document.body.appendChild(s);
  });
  return checkoutScript;
}

const NOT_COMPLETED = "Payment not completed. You can try again.";
const PROVIDER_DOWN = "We couldn't reach the payment service. Please try again.";
/** The guest paid at Razorpay but our check didn't answer: the webhook will still confirm it. */
const CHECKING = "We're checking your payment. This page updates by itself; you won't be charged twice.";

/** A server action that rejects (network, server crash) becomes a message instead of the error screen. */
async function orFailure<T>(call: () => Promise<T>): Promise<T | null> {
  try {
    return await call();
  } catch {
    return null;
  }
}

/** "The payment failed: <reason>. You can try again." with the reason cut to 120 characters. */
export function failedText(reason: string | undefined): string {
  const r = (reason ?? "").trim().replace(/[.\s]+$/, "").slice(0, 120).trim() || "The payment didn't go through";
  return `The payment failed: ${r}. You can try again.`;
}

type Note = { error?: string; message?: string };

function noteFor(r: VerifyPaymentResult): Note {
  if (!r.ok) return { error: r.error };
  switch (r.result.status) {
    case "confirmed":
    case "already_confirmed":
      return {}; // the page refreshes to "Confirmed. Paid ₹…"
    case "late":
      return { error: "Your payment arrived after this booking expired. We'll refund it within 2 working days." };
    case "mismatch":
      return { error: "Something went wrong with this payment. The resort will contact you." };
    case "failed":
      return { error: failedText(r.result.reason) };
  }
}

/**
 * The pay screen's button and its messages. Rendered for every booking status at the same place on the page,
 * so a message (a late payment, say) survives the page refreshing underneath it; the button shows only while
 * `payable`.
 */
export function PayButton({ bookingId, amountLabel, payable, autoStart = false }: { bookingId: string; amountLabel: string; payable: boolean; autoStart?: boolean }) {
  const [pending, startTransition] = useTransition();
  const [note, setNote] = useState<Note>({});
  const [fakeOrderId, setFakeOrderId] = useState<string | null>(null);
  const router = useRouter();

  const verified = (r: VerifyPaymentResult) => setNote(noteFor(r));

  function pay() {
    setNote({});
    startTransition(async () => {
      const started = await orFailure(() => startPaymentAction(bookingId));
      if (!started) {
        setNote({ error: PROVIDER_DOWN });
        return;
      }
      if (!started.ok) {
        setNote({ error: started.error });
        return;
      }
      const p = started.payment;
      if (p.provider === "fake") {
        setFakeOrderId(p.orderId);
        return;
      }
      try {
        await loadCheckout();
      } catch {
        setNote({ error: PROVIDER_DOWN });
        return;
      }
      let settled = false;
      const checkout = new window.Razorpay!({
        key: p.keyId,
        order_id: p.orderId,
        amount: p.amountMinor,
        currency: "INR",
        name: "Gomugham",
        description: p.reference,
        prefill: p.prefill,
        handler: (r) => {
          settled = true;
          startTransition(async () => {
            const result = await orFailure(() => verifyPaymentAction({
              bookingId, orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature,
            }));
            if (result) {
              verified(result);
            } else {
              setNote({ message: CHECKING });
              router.refresh();
            }
          });
        },
        modal: {
          ondismiss: () => {
            if (!settled) setNote((n) => (n.error ? n : { message: NOT_COMPLETED }));
          },
        },
      });
      // Razorpay keeps its window open after a failure so the guest can try another way; say what happened.
      checkout.on("payment.failed", (r) => setNote({ error: failedText(r.error?.description) }));
      checkout.open();
    });
  }

  // Arrived from "Confirm & Pay": open the payment once. The address is cleaned first, so a reload does not reopen it.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoStart || !payable || autoStarted.current) return;
    autoStarted.current = true;
    window.history.replaceState(null, "", window.location.pathname);
    pay();
  });

  return (
    <div className="grid justify-items-start gap-3">
      {payable ? (
        <Button type="button" size="lg" disabled={pending} onClick={pay}>
          {pending ? "Please wait…" : `Pay ${amountLabel} now`}
        </Button>
      ) : null}
      <FormMessage error={note.error} message={note.message} />
      {fakeOrderId ? (
        <TestPaymentDialog
          amountLabel={amountLabel}
          onClose={() => {
            setFakeOrderId(null);
            setNote({ message: NOT_COMPLETED });
          }}
          onResult={(outcome) => {
            const orderId = fakeOrderId;
            setFakeOrderId(null);
            startTransition(async () => {
              const result = await orFailure(() => fakePaymentAction({ bookingId, orderId, outcome }));
              setNote(result ? noteFor(result) : { error: PROVIDER_DOWN });
            });
          }}
        />
      ) : null}
    </div>
  );
}

/** Dev and e2e only (PAYMENT_PROVIDER=fake): stands in for Razorpay's window. The server makes the payment ids. */
function TestPaymentDialog({
  amountLabel, onClose, onResult,
}: { amountLabel: string; onClose: () => void; onResult: (outcome: "ok" | "fail") => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto grid w-[min(24rem,calc(100vw-2rem))] gap-4 rounded-card border bg-background p-6 text-foreground shadow-lg backdrop:bg-black/50"
    >
      <h2 id={titleId} className="text-lg font-semibold">Test payment (no money moves)</h2>
      <p className="text-sm text-muted-foreground">Pretend to pay {amountLabel}, or pretend the payment fails.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => onResult("ok")}>Pay</Button>
        <Button type="button" variant="outline" onClick={() => onResult("fail")}>Fail</Button>
        <Button type="button" variant="ghost" onClick={onClose}>Close</Button>
      </div>
    </dialog>
  );
}
