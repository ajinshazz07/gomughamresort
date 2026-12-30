import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "@/server/security/csp";

const rule = (csp: string, name: string) => csp.split("; ").find((d) => d.startsWith(`${name} `))?.split(" ").slice(1) ?? [];

describe("contentSecurityPolicy", () => {
  const live = contentSecurityPolicy({ supabaseOrigin: "https://db.example", dev: false });
  it("runs scripts only from the site, Google Analytics and Razorpay", () => {
    expect(rule(live, "script-src")).toEqual(["'self'", "'unsafe-inline'", "https://*.googletagmanager.com", "https://*.razorpay.com"]);
  });
  it("blocks plugins, framing, and forms or base addresses pointing elsewhere", () => {
    expect(rule(live, "object-src")).toEqual(["'none'"]);
    expect(rule(live, "frame-ancestors")).toEqual(["'none'"]);
    expect(rule(live, "base-uri")).toEqual(["'self'"]);
    expect(rule(live, "form-action")).toEqual(["'self'", "https://*.razorpay.com"]);
  });
  it("allows photos from our own storage", () => expect(rule(live, "img-src")).toContain("https://db.example"));
  it("allows eval in development only", () => {
    expect(live).not.toContain("unsafe-eval");
    expect(contentSecurityPolicy({ supabaseOrigin: "https://db.example", dev: true })).toContain("'unsafe-eval'");
  });
});
