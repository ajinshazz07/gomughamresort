import { describe, expect, it, vi } from "vitest";

const row = {
  id: "b1", reference: "KR-ABC234", status: "confirmed", check_in: "2027-01-09", check_out: "2027-01-10", adults: 2, children: 0, rooms_count: 1, room_type_id: "rt",
  room_type_name: "Deluxe Sea View", rate_plan_name: "Room only", meal_plan: "room_only", cancellation_policy: "", subtotal_minor: 1, tax_minor: 0, total_minor: 1,
  guest_name: "Ann", guest_email: null, guest_phone: null, special_requests: "", created_at: "2026-12-30T00:00:00Z", inventory_holds: [], booking_rooms: [], booking_sources: null,
};
const { asked, client } = vi.hoisted(() => {
  const asked: string[] = [];
  const client = (who: string, one: () => unknown) => ({
    from: () => {
      const q: Record<string, unknown> = {};
      for (const m of ["eq", "neq", "in", "lt", "gt", "order"]) q[m] = () => q;
      q.select = (columns: string) => { asked.push(`${who}: ${columns}`); return q; };
      q.single = q.maybeSingle = async () => ({ data: one(), error: null });
      q.then = (done: (v: unknown) => void) => done({ data: [], error: null });
      return q;
    },
  });
  return { asked, client };
});
vi.mock("@/server/supabase/server", () => ({ createClient: async () => client("session", () => row) }));
vi.mock("@/server/supabase/admin", () => ({ createAdminClient: () => client("server", () => ({ staff_note: "VIP", cancel_reason: null })) }));
const { permission } = vi.hoisted(() => ({ permission: vi.fn() }));
vi.mock("@/features/auth/services/session", () => ({ requirePermission: permission }));

import { getStaffBooking } from "@/features/bookings/services/staff-bookings.service";

describe("getStaffBooking", () => {
  it("shows staff their note without asking for it as the signed-in account", async () => {
    expect((await getStaffBooking("KR-ABC234"))?.staffNote).toBe("VIP");
    expect(asked.filter((a) => a.startsWith("session")).join()).not.toMatch(/staff_note|cancel_reason/);
  });
  it("reads nothing without permission", async () => {
    asked.length = 0;
    permission.mockRejectedValueOnce(new Error("no"));
    await expect(getStaffBooking("KR-ABC234")).rejects.toThrow("no");
    expect(asked).toEqual([]);
  });
});
