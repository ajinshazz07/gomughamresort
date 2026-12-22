import { describe, expect, it } from "vitest";
import { AvailabilityError, availabilityKeys, shouldRetry } from "@/features/availability/hooks/use-availability";

describe("shouldRetry", () => {
  it("retries a network failure and a server error, twice at most", () => {
    expect(shouldRetry(0, new AvailabilityError("offline"))).toBe(true);
    expect(shouldRetry(1, new AvailabilityError("boom", 500))).toBe(true);
    expect(shouldRetry(2, new AvailabilityError("boom", 500))).toBe(false);
  });
  it("does not retry when the server said no", () => {
    expect(shouldRetry(0, new AvailabilityError("Check the search details.", 400))).toBe(false);
    expect(shouldRetry(0, new AvailabilityError("Too many searches.", 429))).toBe(false);
  });
});

describe("availabilityKeys", () => {
  const a = { checkIn: "2027-02-10", checkOut: "2027-02-12", adults: 2, children: 0, rooms: 1 };
  it("is the same for the same search and different when any part changes", () => {
    expect(availabilityKeys.search(a)).toEqual(availabilityKeys.search({ ...a }));
    expect(availabilityKeys.search(a)).not.toEqual(availabilityKeys.search({ ...a, rooms: 2 }));
    expect(availabilityKeys.search(a)).not.toEqual(availabilityKeys.search({ ...a, checkOut: "2027-02-13" }));
  });
});
