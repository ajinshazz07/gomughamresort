"use client";

import { environmentManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Prices are checked again on the server when a room is held, so a short cache is safe; this just stops
        // several room cards and quick revisits from asking for the same search again.
        staleTime: 30_000,
        refetchOnWindowFocus: true,
      },
    },
  });
}

let browserClient: QueryClient | undefined;

/** A fresh client for every server render; one shared client in the browser (not re-created if React suspends). */
function getQueryClient() {
  if (environmentManager.isServer()) return makeQueryClient();
  browserClient ??= makeQueryClient();
  return browserClient;
}

/** Client-side server-state cache for the public website. Server data is still read in Server Components. */
export function Providers({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={getQueryClient()}>{children}</QueryClientProvider>;
}
