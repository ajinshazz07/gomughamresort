import { describe, expect, it } from "vitest";
import { formatInr, rupeesToMinor } from "@/shared/lib/money";

describe("formatInr", () => {
  it("shows whole rupees without decimals", () => {
    expect(formatInr(650000)).toBe("₹6,500");
    expect(formatInr(0)).toBe("₹0");
  });
  it("uses Indian digit grouping", () => {
    expect(formatInr(12500000)).toBe("₹1,25,000");
    expect(formatInr(1000000000)).toBe("₹1,00,00,000");
  });
  it("shows paise when there are any", () => {
    expect(formatInr(650050)).toBe("₹6,500.50");
    expect(formatInr(650005)).toBe("₹6,500.05");
  });
  it("accepts bigint totals", () => {
    expect(formatInr(BigInt(1890000))).toBe("₹18,900");
  });
});

describe("rupeesToMinor", () => {
  it("reads plain and grouped rupees", () => {
    expect(rupeesToMinor("6500")).toBe(650000);
    expect(rupeesToMinor("6,500")).toBe(650000);
    expect(rupeesToMinor(" 1,25,000 ")).toBe(12500000);
  });
  it("reads paise without float drift", () => {
    expect(rupeesToMinor("7,500.01")).toBe(750001);
    expect(rupeesToMinor("6500.5")).toBe(650050);
    expect(rupeesToMinor("0.29")).toBe(29);
  });
  it("refuses what is not a price", () => {
    for (const s of ["-5", "1.234", "abc", "", "6 500", "₹6500", "1e3", "."]) {
      expect(rupeesToMinor(s)).toBeNull();
    }
  });
});
