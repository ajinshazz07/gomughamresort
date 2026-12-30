import { describe, expect, it } from "vitest";
import { buildStayReport, reportRange } from "@/features/reports/lib/report";

const today = "2026-12-30";

describe("reportRange", () => {
  it("starts on this month, whole month included", () => {
    expect(reportRange({}, today)).toEqual({ period: "this-month", from: "2026-12-01", to: "2026-12-31", error: null });
  });
  it("knows the other periods, across a year end", () => {
    expect(reportRange({ period: "last-month" }, "2027-01-15")).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
    expect(reportRange({ period: "next-month" }, today)).toMatchObject({ from: "2027-01-01", to: "2027-01-31" });
    expect(reportRange({ period: "last-30" }, today)).toMatchObject({ from: "2026-12-01", to: "2026-12-30" });
    expect(reportRange({ period: "this-year" }, today)).toMatchObject({ from: "2026-01-01", to: "2026-12-31" });
  });
  it("takes chosen dates", () => {
    expect(reportRange({ from: "2027-02-10", to: "2027-02-12" }, today)).toEqual({ period: "custom", from: "2027-02-10", to: "2027-02-12", error: null });
  });
  it("falls back to this month and says why when the dates are wrong", () => {
    for (const bad of [{ from: "2027-02-12", to: "2027-02-10" }, { from: "2027-02-30", to: "2027-03-02" }, { from: "x", to: "" }, { from: "2025-01-01", to: "2026-12-31" }]) {
      const r = reportRange(bad, today);
      expect(r.from).toBe("2026-12-01");
      expect(r.error).toBeTruthy();
    }
  });
});

describe("buildStayReport", () => {
  const types = [{ id: "sea", name: "Deluxe Sea View", rooms: 6 }, { id: "cot", name: "Garden Cottage", rooms: 4 }];
  const night = (bookingId: string, stayDate: string, roomTypeId: string, rooms: number, priceMinor: number, taxMinor: number) => ({ bookingId, stayDate, roomTypeId, rooms, priceMinor, taxMinor });

  it("multiplies the per-room price by the rooms and works out occupancy and the average rate", () => {
    const r = buildStayReport("2027-02-10", "2027-02-11", types, [
      night("a", "2027-02-10", "sea", 2, 650000, 32500),
      night("a", "2027-02-11", "sea", 2, 650000, 32500),
      night("b", "2027-02-10", "cot", 1, 550000, 27500),
    ]);
    expect(r.total).toEqual({ stays: 2, nightsSold: 5, nightsAvailable: 20, occupancyPct: 25, revenueMinor: 3150000, taxMinor: 157500, averageRateMinor: 630000 });
    expect(r.byRoomType.map((t) => [t.name, t.stays, t.nightsSold, t.nightsAvailable, t.revenueMinor])).toEqual([["Deluxe Sea View", 1, 4, 12, 2600000], ["Garden Cottage", 1, 1, 8, 550000]]);
    expect(r.buckets).toEqual([{ label: "10 Feb", revenueMinor: 1850000, nightsSold: 3 }, { label: "11 Feb", revenueMinor: 1300000, nightsSold: 2 }]);
  });
  it("keeps one decimal of occupancy, so a quiet period does not read as empty", () => {
    const r = buildStayReport("2026-01-01", "2026-12-31", [{ id: "sea", name: "Sea", rooms: 12 }], [night("a", "2026-12-22", "sea", 5, 100, 5)]);
    expect(r.total.occupancyPct).toBe(0.1);
  });
  it("has zeros, not errors, with no stays or no rooms", () => {
    const r = buildStayReport("2027-02-10", "2027-02-10", [], []);
    expect(r.total).toMatchObject({ stays: 0, nightsSold: 0, occupancyPct: 0, averageRateMinor: 0 });
    expect(r.buckets).toEqual([{ label: "10 Feb", revenueMinor: 0, nightsSold: 0 }]);
  });
  it("groups long periods by month, empty months included", () => {
    const r = buildStayReport("2026-11-01", "2027-02-28", types, [night("a", "2027-02-10", "sea", 1, 100, 5), night("a", "2027-02-11", "sea", 1, 100, 5)]);
    expect(r.buckets.map((b) => [b.label, b.revenueMinor])).toEqual([["Nov 2026", 0], ["Dec 2026", 0], ["Jan 2027", 0], ["Feb 2027", 200]]);
  });
  it("keeps a stay in a room type that no longer has rooms", () => {
    const r = buildStayReport("2027-02-10", "2027-02-10", types, [night("a", "2027-02-10", "gone", 1, 100, 5)]);
    expect(r.byRoomType.at(-1)).toMatchObject({ name: "Other", nightsSold: 1, nightsAvailable: 0, occupancyPct: 0 });
    expect(r.total.nightsSold).toBe(1);
  });
});
