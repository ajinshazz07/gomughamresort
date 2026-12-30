import { describe, expect, it } from "vitest";
import { consentState, isLiveSite } from "@/features/analytics/lib/consent";

describe("isLiveSite", () => {
  it("counts visitors on the public site", () => {
    expect(isLiveSite("ajinsha.art")).toBe(true);
    expect(isLiveSite("www.ajinsha.art")).toBe(true);
  });
  it("leaves out local development and Vercel copies", () => {
    for (const host of ["localhost", "127.0.0.1", "192.168.220.16", "kovalamresort.vercel.app"]) expect(isLiveSite(host)).toBe(false);
  });
});

describe("consentState", () => {
  it("asks until the visitor has chosen, then remembers the choice", () => {
    expect(consentState("ajinsha.art", null)).toBe("ask");
    expect(consentState("ajinsha.art", "nonsense")).toBe("ask");
    expect(consentState("ajinsha.art", "granted")).toBe("granted");
    expect(consentState("ajinsha.art", "denied")).toBe("denied");
  });
  it("is off away from the live site, whatever was chosen", () => {
    expect(consentState("localhost", "granted")).toBe("off");
  });
});
