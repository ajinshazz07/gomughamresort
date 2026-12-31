/**
 * Which addresses the browser may load from. Inline scripts run only with the visit's `nonce`: the proxy makes one per
 * request and Next puts it on its own scripts. Without a nonce (static files) no inline script runs.
 */
export function contentSecurityPolicy({ supabaseOrigin, dev, nonce }: { supabaseOrigin: string; dev: boolean; nonce?: string }): string {
  const razorpay = "https://*.razorpay.com";
  const google = ["https://*.googletagmanager.com", "https://*.google-analytics.com", "https://*.analytics.google.com"];
  const rules: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", ...(nonce ? [`'nonce-${nonce}'`] : []), ...(dev ? ["'unsafe-eval'"] : []), google[0], razorpay],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", supabaseOrigin, google[0], google[1], razorpay],
    "media-src": ["'self'", "blob:", supabaseOrigin],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", ...(dev ? ["ws:"] : []), supabaseOrigin, ...google, razorpay],
    "frame-src": [razorpay],
    "worker-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'", razorpay],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(rules).map(([name, sources]) => `${name} ${sources.join(" ")}`).join("; ");
}
