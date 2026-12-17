import type { NextRequest } from "next/server";
import { UserFacingError } from "@/shared/lib/action-error";
import { availabilityQuerySchema } from "@/features/rooms/schemas/schemas";
import { searchAvailability } from "@/features/availability/services/availability.service";
import { TOO_MANY_SEARCHES, searchAllowed } from "@/features/availability/services/search-limit";

const NO_STORE = { "Cache-Control": "no-store" };

/** GET /api/availability?checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD&adults=2&children=0&rooms=1 (public, spec §8). */
export async function GET(request: NextRequest) {
  if (!(await searchAllowed(request.headers))) {
    return Response.json({ error: TOO_MANY_SEARCHES }, { status: 429, headers: { ...NO_STORE, "Retry-After": "60" } });
  }

  const parsed = availabilityQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Check the search details." }, { status: 400, headers: NO_STORE });
  }

  try {
    const offers = await searchAvailability(parsed.data);
    return Response.json({ offers }, { headers: NO_STORE });
  } catch (e) {
    if (e instanceof UserFacingError) return Response.json({ error: e.message }, { status: 400, headers: NO_STORE });
    console.error(e);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500, headers: NO_STORE });
  }
}
