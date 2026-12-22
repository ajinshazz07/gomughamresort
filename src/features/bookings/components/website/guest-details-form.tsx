"use client";

import { useEffect, useId } from "react";
import { FormField } from "@/shared/ui/form-field";
import { FormMessage } from "@/shared/ui/form-message";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { useActionForm } from "@/shared/hooks/use-action-form";
import {
  ARRIVAL_TIMES, COUNTRY_CODES, OCCASIONS, checkoutFormSchema, splitPhone, toGuestDetails, type CheckoutForm,
} from "@/features/bookings/lib/checkout-form";
import type { GuestDetails } from "@/features/bookings/schemas/schemas";
import { completeBookingAction } from "@/app/(website)/book/actions";

const select = "h-9 rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/** The form's id, so the phone's bottom bar can submit it. */
export const GUEST_FORM_ID = "guest-details";

/**
 * Guest details and optional preferences. What is typed is kept for this tab (by booking), so a reload or a trip back
 * does not lose it.
 */
export function GuestDetailsForm({ defaults, party, amountLabel }: { defaults: GuestDetails; party: string; amountLabel: string }) {
  const { form, onSubmit, pending, error } = useActionForm(
    checkoutFormSchema,
    {
      guestName: defaults.guestName, guestEmail: defaults.guestEmail, ...splitPhone(defaults.guestPhone),
      arrivalTime: "", occasion: "", dietary: "", specialRequests: "",
    },
    (v) => completeBookingAction(toGuestDetails(defaults.bookingId, v)),
  );
  const { errors } = form.formState;
  const { reset, watch, getValues } = form;
  const id = useId();
  const draftKey = `checkout:${defaults.bookingId}`;

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(draftKey);
      if (saved) reset({ ...getValues(), ...(JSON.parse(saved) as Partial<CheckoutForm>) }, { keepDefaultValues: true });
    } catch {
      // Storage blocked or a damaged draft: start with the prefilled values.
    }
    const sub = watch((values) => {
      try {
        sessionStorage.setItem(draftKey, JSON.stringify(values));
      } catch {
        // Private browsing can refuse storage; the form still works.
      }
    });
    return () => sub.unsubscribe();
  }, [draftKey, reset, watch, getValues]);

  const problem = (text: string | undefined, key: string) =>
    text ? <p id={`${id}-${key}-error`} role="alert" className="text-sm text-destructive">{text}</p> : null;
  // Only the required fields: the optional ones have their own message beside them.
  const missingRequired = Boolean(errors.guestName || errors.guestEmail || errors.phoneNumber);
  const card = "grid gap-4 rounded-card border bg-card p-5 shadow-sm sm:p-6";

  return (
    <form id={GUEST_FORM_ID} onSubmit={onSubmit} noValidate className="grid gap-6">
      <section aria-labelledby={`${id}-details`} className={card}>
        <h2 id={`${id}-details`} className="text-lg font-semibold">Guest details</h2>
        <p className="text-sm text-muted-foreground">Guests: {party}</p>
        {missingRequired ? (
          <p role="alert" className="text-sm font-medium text-destructive">Please fill in the fields marked * to continue.</p>
        ) : null}
        <FormField id={`${id}-name`} label="Full name" required autoComplete="name" maxLength={100} {...form.register("guestName")} error={errors.guestName?.message} />
        <FormField id={`${id}-email`} label="Email" required type="email" autoComplete="email" maxLength={254} {...form.register("guestEmail")} error={errors.guestEmail?.message} />
        <div className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] items-start gap-3">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-code`}>Country code</Label>
            <select id={`${id}-code`} autoComplete="tel-country-code" className={select} {...form.register("countryCode")}>
              <option value="">Other</option>
              {COUNTRY_CODES.map(([code, name]) => <option key={code} value={code}>{code} {name}</option>)}
            </select>
          </div>
          <FormField id={`${id}-phone`} label="Mobile number" required type="tel" autoComplete="tel-national" maxLength={20} {...form.register("phoneNumber")} error={errors.phoneNumber?.message} />
        </div>
      </section>

      <section aria-labelledby={`${id}-stay`} className={card}>
        <div className="grid gap-1">
          <h2 id={`${id}-stay`} className="text-lg font-semibold">Stay preferences</h2>
          <p className="text-sm text-muted-foreground">All optional. The resort will try its best, but these are not guaranteed.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-arrival`}>Estimated arrival time</Label>
            <select id={`${id}-arrival`} className={select} {...form.register("arrivalTime")}>
              <option value="">Choose a time</option>
              {ARRIVAL_TIMES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-occasion`}>Special occasion</Label>
            <select id={`${id}-occasion`} className={select} {...form.register("occasion")}>
              <option value="">None</option>
              {OCCASIONS.map((o) => <option key={o}>{o}</option>)}
            </select>
          </div>
        </div>
        <FormField id={`${id}-dietary`} label="Dietary requirements" maxLength={100} {...form.register("dietary")} error={errors.dietary?.message} />
        <div className="grid gap-2">
          <Label htmlFor={`${id}-requests`}>Special requests</Label>
          <Textarea
            id={`${id}-requests`}
            rows={3}
            maxLength={500}
            aria-invalid={errors.specialRequests ? true : undefined}
            aria-describedby={errors.specialRequests ? `${id}-requests-error` : undefined}
            {...form.register("specialRequests")}
          />
          {problem(errors.specialRequests?.message, "requests")}
        </div>
      </section>

      <section aria-labelledby={`${id}-payment`} className={card}>
        <h2 id={`${id}-payment`} className="text-lg font-semibold">Payment</h2>
        <p className="text-sm text-muted-foreground">
          You pay {amountLabel} online through Razorpay. Choose how to pay in its secure window. Your booking is confirmed
          only after the payment is verified.
        </p>
        <FormMessage error={error} />
        <Button type="submit" size="lg" disabled={pending} className="hidden justify-self-stretch lg:inline-flex">
          {pending ? "Please wait…" : "Confirm & Pay"}
        </Button>
      </section>
    </form>
  );
}
