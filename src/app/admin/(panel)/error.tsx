"use client";

import { Button } from "@/components/ui/button";

/** Last-resort error screen inside the admin panel (keeps the sidebar and header). */
export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="grid max-w-lg gap-3 rounded-xl border border-destructive p-4">
      <h1 className="font-semibold">Something went wrong</h1>
      <p className="text-sm text-muted-foreground">Your last change may not have been saved. Try again, or reload the page.</p>
      <Button type="button" variant="outline" onClick={reset} className="justify-self-start">
        Try again
      </Button>
    </div>
  );
}
