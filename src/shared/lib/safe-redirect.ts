const BASE = "http://same-site.invalid";

/** Returns `next` only when it is a same-site path; anything else becomes `fallback`. */
export function safeRedirectPath(next: string | null | undefined, fallback = "/"): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  // Browsers strip tab/CR/LF from URLs, so "/\t/evil.example" would become "//evil.example".
  if (/[\u0000-\u001F\u007F\s]/.test(next)) return fallback;

  const url = new URL(next, BASE);
  if (url.origin !== BASE) return fallback;
  return url.pathname + url.search + url.hash;
}
