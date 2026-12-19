"use client";

import { useEffect } from "react";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { FormMessage } from "@/shared/ui/form-message";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { useActionForm } from "@/shared/hooks/use-action-form";
import { sendEnquiryAction } from "../actions";
import { buildWhatsAppMessage, whatsAppUrl } from "../lib/whatsapp";
import { enquirySchema, type EnquiryInput } from "../schemas/enquiry";

const EMPTY: EnquiryInput = { name: "", phone: "", email: "", checkIn: "", checkOut: "", guests: "", message: "", website: "" };

/** The contact form: "Send enquiry" saves it and emails the resort; "Send on WhatsApp" opens WhatsApp with the same details filled in. */
export function EnquiryForm({ resortName, whatsapp }: { resortName: string; whatsapp: string }) {
  const { form, onSubmit, pending, error, message } = useActionForm(enquirySchema, EMPTY, sendEnquiryAction);
  const { errors } = form.formState;
  useEffect(() => {
    if (message) form.reset(EMPTY);
  }, [message, form]);

  const waHref = whatsAppUrl(whatsapp, buildWhatsAppMessage(resortName, form.watch()));

  return (
    <form onSubmit={onSubmit} noValidate aria-label="Send us an enquiry" className="grid gap-4 sm:grid-cols-2">
      <FormField id="enquiry-name" label="Your name" autoComplete="name" maxLength={120} {...form.register("name")} error={errors.name?.message} />
      <FormField id="enquiry-phone" label="Phone" type="tel" autoComplete="tel" maxLength={30} {...form.register("phone")} error={errors.phone?.message} />
      <FormField id="enquiry-email" label="Email (optional)" type="email" autoComplete="email" maxLength={254} {...form.register("email")} error={errors.email?.message} />
      <FormField id="enquiry-guests" label="Guests (optional)" type="number" min={1} max={30} inputMode="numeric" {...form.register("guests")} error={errors.guests?.message} />
      <FormField id="enquiry-check-in" label="Check-in (optional)" type="date" {...form.register("checkIn")} error={errors.checkIn?.message} />
      <FormField id="enquiry-check-out" label="Check-out (optional)" type="date" {...form.register("checkOut")} error={errors.checkOut?.message} />
      <div className="grid gap-2 sm:col-span-2">
        <Label htmlFor="enquiry-message">Message</Label>
        <Textarea id="enquiry-message" rows={5} maxLength={2000} aria-invalid={errors.message ? true : undefined} aria-describedby={errors.message ? "enquiry-message-error" : undefined} {...form.register("message")} />
        {errors.message ? <p id="enquiry-message-error" className="text-sm text-destructive">{errors.message.message}</p> : null}
      </div>
      {/* Honeypot: hidden from people and screen readers; bots fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>Website<input type="text" tabIndex={-1} autoComplete="off" {...form.register("website")} /></label>
      </div>
      <FormMessage error={error} message={message} />
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Send enquiry"}</Button>
        {waHref ? (
          <a href={waHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center justify-center border border-current px-6 text-[0.7rem] font-medium tracking-[0.18em] uppercase transition-colors hover:bg-black/5">
            Send on WhatsApp
          </a>
        ) : null}
      </div>
    </form>
  );
}
