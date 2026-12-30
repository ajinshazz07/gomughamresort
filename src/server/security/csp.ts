/**
 * Which addresses the browser may load from. Pages are prerendered, so Next's inline scripts can't carry a
 * per-request nonce: 'unsafe-inline' has to stay, and this mainly stops scripts and forms from other sites.
 */
export function contentSecurityPolicy({ supabaseOrigin, dev }: { supabaseOrigin: string; dev: boolean }): string {
  const razorpay = "https://*.razorpay.com";
  const google = ["https://*.googletagmanager.com", "https://*.google-analytics.com", "https://*.analytics.google.com"];
  const rules: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : []), google[0], razorpay],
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
