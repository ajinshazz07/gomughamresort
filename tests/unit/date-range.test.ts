import { describe, expect, it } from "vitest";
import { expandDates, todayInResort, WEEKDAYS } from "@/shared/lib/date-range";

const ALL = [1, 2, 3, 4, 5, 6, 7];

describe("expandDates", () => {
  it("lists every date in the range, across a month end", () => {
    expect(expandDates("2027-01-30", "2027-02-02", ALL)).toEqual(["2027-01-30", "2027-01-31", "2027-02-01", "2027-02-02"]);
  });
  it("keeps only the chosen ISO weekdays (Fri = 5, Sat = 6)", () => {
    expect(expandDates("2027-03-01", "2027-03-14", [5, 6])).toEqual(["2027-03-05", "2027-03-06", "2027-03-12", "2027-03-13"]);
  });
  it("handles a leap day", () => {
    expect(expandDates("2028-02-28", "2028-03-01", ALL)).toEqual(["2028-02-28", "2028-02-29", "2028-03-01"]);
  });
  it("a single day", () => {
    expect(expandDates("2027-01-01", "2027-01-01", ALL)).toEqual(["2027-01-01"]);
  });
  it("refuses a backwards range or more than 366 days", () => {
    expect(() => expandDates("2027-01-02", "2027-01-01", [1])).toThrow(RangeError);
    expect(() => expandDates("2027-01-01", "2028-01-03", ALL)).toThrow(RangeError);
    expect(expandDates("2027-01-01", "2028-01-01", ALL)).toHaveLength(366);
  });
  it("names the weekdays Monday first", () => {
    expect(WEEKDAYS.map((w) => w.value)).toEqual(ALL);
    expect(WEEKDAYS[0].label).toBe("Mon");
  });
});

describe("todayInResort", () => {
  it("is the India date, not the UTC date", () => {
    expect(todayInResort(new Date("2027-01-01T19:00:00Z"))).toBe("2027-01-02"); // 00:30 IST
    expect(todayInResort(new Date("2027-01-01T18:00:00Z"))).toBe("2027-01-01"); // 23:30 IST
  });
});
