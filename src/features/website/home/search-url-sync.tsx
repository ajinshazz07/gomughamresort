"use client";

import { Suspense, useEffect } from "react";
import { useSearchStore } from "@/features/website/lib/search.store";
import { useUrlSearch } from "@/features/website/lib/use-url-search";

function Sync() {
  const search = useUrlSearch();
  const seed = useSearchStore((s) => s.seed);
  const { checkIn, checkOut, adults, children, rooms } = search ?? {};

  // Runs when the address carries a different search, not on every edit in the bars.
  useEffect(() => {
    if (checkIn && checkOut && adults && rooms !== undefined && children !== undefined) {
      seed({ checkIn, checkOut, adults, children, rooms });
    }
  }, [seed, checkIn, checkOut, adults, children, rooms]);

  return null;
}

/** After a search the bars show the dates and guests that were searched, and stay that way on refresh. Renders nothing. */
export function SearchUrlSync() {
  return (
    <Suspense fallback={null}>
      <Sync />
    </Suspense>
  );
}
