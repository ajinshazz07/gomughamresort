"use client";

import { ForkKnifeIcon } from "@/shared/ui/icons";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { changeMealPlanAction } from "@/app/(website)/book/actions";
import { formatInr } from "@/shared/lib/money";
import { plural } from "@/shared/lib/format";

/**
 * "Add breakfast" checkbox. `extraMinor` is the whole stay's extra cost with GST; the database re-prices the booking
 * when the box changes, and the page then refreshes with the new totals.
 */
export function BreakfastOption({ bookingId, included, extraMinor, perNightMinor, nights }: {
  bookingId: string; included: boolean; extraMinor: number; perNightMinor: number; nights: number;
}) {
  const router = useRouter();
  const id = useId();
  const [workingFrom, setWorkingFrom] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = workingFrom === included; // clears by itself once the refreshed page shows the new choice

  async function change(next: boolean) {
    setError(null);
    setWorkingFrom(included);
    const result = await changeMealPlanAction({ bookingId, breakfast: next });
    if (!result.ok) { setWorkingFrom(null); setError(result.error); return; }
    router.refresh();
    setTimeout(() => setWorkingFrom(null), 6000); // never leave the box locked if the refresh is slow
  }

  return (
    <section aria-labelledby={`${id}-title`} className="grid gap-2 rounded-media bg-kr-peach/40 p-4">
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3">
        <input
          id={id}
          type="checkbox"
          checked={included}
          disabled={busy}
          onChange={(e) => void change(e.target.checked)}
          className="mt-1 size-5 shrink-0 accent-kr-primary"
        />
        <span className="grid flex-1 gap-0.5">
          <span id={`${id}-title`} className="inline-flex items-center gap-2 font-medium"><ForkKnifeIcon weight="duotone" className="size-5 text-kr-primary" aria-hidden="true" />Add breakfast</span>
          <span className="text-sm text-muted-foreground">Kerala breakfast every morning for your party.</span>
        </span>
        <span className="text-right leading-tight">
          <span className="block font-semibold">+{formatInr(perNightMinor)}</span>
          <span className="block text-xs text-muted-foreground">per night</span>
        </span>
      </label>
      <p className="pl-8 text-xs text-muted-foreground" role="status">
        {busy ? "Updating your price…" : `${included ? "Added" : "Adds"} ${formatInr(extraMinor)} for ${plural(nights, "night")}, GST included.`}
      </p>
      {error ? <p role="alert" className="pl-8 text-sm text-destructive">{error}</p> : null}
    </section>
  );
}
