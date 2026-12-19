"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { FormMessage } from "@/shared/ui/form-message";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { useActionForm } from "@/shared/hooks/use-action-form";
import type { ActionResult } from "@/features/auth/schemas/auth";
import { sendEnquiryAction } from "../actions";
import { buildWhatsAppMessage, whatsAppUrl } from "../lib/whatsapp";
import { enquirySchema, type EnquiryInput } from "../schemas/enquiry";

const EMPTY: EnquiryInput = { name: "", phone: "", email: "", checkIn: "", checkOut: "", guests: "", message: "", website: "" };

/**
 * The contact form. "Send enquiry" saves the enquiry (and emails the resort) and then opens WhatsApp with
 * every entered detail already typed into the chat, so the guest only has to press send there.
 */
export function EnquiryForm({ resortName, whatsapp }: { resortName: string; whatsapp: string }) {
  // The WhatsApp tab is opened inside the click (browsers block pop-ups opened after a wait) and pointed at the chat once the details are validated.
  const chat = useRef<Window | null>(null);
  const sending = useRef(false);
  const [chatLink, setChatLink] = useState<string | null>(null);

  const action = async (values: EnquiryInput): Promise<ActionResult> => {
    sending.current = true;
    const saved = await sendEnquiryAction(values);
    const href = whatsAppUrl(whatsapp, buildWhatsAppMessage(resortName, values));
    if (!href) return saved;
    if (chat.current) {
      chat.current.location.href = href;
      chat.current = null;
    } else {
      setChatLink(href);
    }
    return { ok: true, message: saved.ok ? "Thank you. We have your enquiry and are opening WhatsApp with your details." : "Opening WhatsApp with your details." };
  };

  const { form, onSubmit, pending, error, message } = useActionForm(enquirySchema, EMPTY, action);
  const { errors } = form.formState;
  useEffect(() => {
    if (message) form.reset(EMPTY);
  }, [message, form]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setChatLink(null);
    sending.current = false;
    if (whatsapp.replace(/\D/g, "")) chat.current = window.open("about:blank", "_blank");
    await onSubmit(e);
    // Validation failed, so nothing is being sent: close the empty tab.
    if (!sending.current && chat.current) {
      chat.current.close();
      chat.current = null;
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="Send us an enquiry" className="grid gap-4 sm:grid-cols-2">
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
      {chatLink ? <p className="text-sm sm:col-span-2">Your browser blocked the new tab. <a href={chatLink} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-4">Open WhatsApp</a></p> : null}
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending}>{pending ? "Sending…" : whatsapp.replace(/\D/g, "") ? "Send enquiry on WhatsApp" : "Send enquiry"}</Button>
      </div>
    </form>
  );
}
