/** "off": not the live site, so no banner and no tracking. "ask": the visitor has not chosen yet. */
export type ConsentState = "off" | "ask" | "granted" | "denied";

const KEY = "analytics-consent";
const CHANGED = "analytics-consent-changed";

/** Local development and Vercel's copies of the site are left out, so the figures are real visitors only. */
export function isLiveSite(hostname: string): boolean {
  return hostname !== "localhost" && !/^[\d.]+$/.test(hostname) && !hostname.endsWith(".vercel.app");
}

export function consentState(hostname: string, stored: string | null): ConsentState {
  if (!isLiveSite(hostname)) return "off";
  return stored === "granted" || stored === "denied" ? stored : "ask";
}

// Browsers that block storage throw; keep the choice for this visit then.
let unsaved: string | null = null;

export function readConsent(): ConsentState {
  let stored = unsaved;
  try {
    stored = localStorage.getItem(KEY) ?? unsaved;
  } catch {}
  return consentState(window.location.hostname, stored);
}

/** Saves the choice; null asks again. */
export function saveConsent(choice: "granted" | "denied" | null) {
  unsaved = choice;
  try {
    if (choice) localStorage.setItem(KEY, choice);
    else localStorage.removeItem(KEY);
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

export function onConsentChange(notify: () => void): () => void {
  window.addEventListener(CHANGED, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(CHANGED, notify);
    window.removeEventListener("storage", notify);
  };
}
