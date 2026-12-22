"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { searchFromParams, type Search } from "./search-params";

/** The search in the address bar, or null. Reads the query string, so the caller needs a Suspense boundary above it. */
export function useUrlSearch(): Search | null {
  const params = useSearchParams();
  return useMemo(() => searchFromParams((name) => params.get(name)), [params]);
}
