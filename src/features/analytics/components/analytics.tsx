"use client";

import Script from "next/script";
import { useEffect, useSyncExternalStore } from "react";
import { onConsentChange, readConsent, saveConsent, type ConsentState } from "../lib/consent";

/** Google Analytics 4 web stream. Public by nature: it is in the page of every site that uses it. */
const GA_ID = "G-D4V5D6PEL4";

const useConsent = () => useSyncExternalStore<ConsentState>(onConsentChange, readConsent, () => "off");

const button = "flex-1 rounded-full border border-kr-forest px-5 py-3 text-[11px] font-medium tracking-[0.2em] text-kr-forest uppercase transition-colors hover:bg-kr-forest hover:text-kr-ivory focus-visible:ring-4 focus-visible:ring-kr-primary/30 focus-visible:outline-none";

/** Google Analytics for the public website. Nothing is requested from Google, and no cookie set, until the visitor accepts. */
export function Analytics() {
  const consent = useConsent();

  // Google's own switch: it also stops a script that loaded before the visitor changed their mind.
  useEffect(() => {
    if (consent === "off") return;
    (window as unknown as Record<string, boolean>)[`ga-disable-${GA_ID}`] = consent !== "granted";
    if (consent === "granted") {
      // Google's start-up snippet, run from here: the script policy blocks inline scripts. gtag.js reads the queue when it loads.
      const w = window as unknown as { dataLayer?: unknown[] };
      const queue = (w.dataLayer ??= []);
      if (queue.length) return; // already started on this page
      // gtag.js only accepts an `arguments` object, not an array.
      const gtag: (...args: unknown[]) => void = function () { queue.push(arguments); }; // eslint-disable-line prefer-rest-params
      gtag("js", new Date());
      gtag("config", GA_ID);
      return;
    }
    const domains = ["", `; domain=${location.hostname}`, `; domain=.${location.hostname.replace(/^www\./, "")}`];
    for (const cookie of document.cookie.split("; ")) {
      const name = cookie.split("=")[0];
      if (name === "_ga" || name.startsWith("_ga_")) for (const d of domains) document.cookie = `${name}=; path=/; max-age=0${d}`;
    }
  }, [consent]);

  if (consent === "granted") {
    return <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />;
  }
  if (consent !== "ask") return null;
  return (
    <section aria-label="Cookie notice" className="fixed inset-x-4 bottom-4 z-50 rounded-card border border-kr-sand bg-kr-ivory p-5 text-kr-charcoal shadow-2xl shadow-kr-charcoal/20 md:right-auto md:left-6 md:bottom-6 md:w-96">
      <p className="font-kr-label text-sm leading-relaxed">We would like to use Google Analytics cookies to see how visitors use this site. They are only set if you accept.</p>
      <div className="mt-4 flex gap-3">
        <button type="button" onClick={() => saveConsent("denied")} className={button}>Decline</button>
        <button type="button" onClick={() => saveConsent("granted")} className={button}>Accept</button>
      </div>
    </section>
  );
}

/** Footer link that asks again, so a choice can be changed at any time. */
export function CookieSettings({ className }: { className?: string }) {
  const consent = useConsent();
  if (consent === "off") return null;
  return <>{" · "}<button type="button" onClick={() => saveConsent(null)} className={className}>Cookie settings</button></>;
}
