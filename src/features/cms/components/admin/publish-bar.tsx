"use client";

import { useState, useTransition } from "react";
import { Button, buttonVariants } from "@/shared/ui/button";
import { publishPageAction, unpublishPageAction } from "@/app/admin/(panel)/cms/actions";
import type { PageStatus } from "@/features/cms/services/pages.service";
import { unsavedMessage, useUnsavedPositions } from "./unsaved-context";

const formatter = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export function PublishBar({ pageId, status, publishedAt, canPublish }: { pageId: string; status: PageStatus; publishedAt: string | null; canPublish: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [sectionErrors, setSectionErrors] = useState<{ position: number; messages: string[] }[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const unsavedPositions = useUnsavedPositions();

  function run(action: typeof publishPageAction, confirmText: string) {
    if (action === publishPageAction && unsavedPositions.length) {
      setMessage(null);
      setSectionErrors([]);
      setError(unsavedMessage(unsavedPositions));
      return;
    }
    if (!confirm(confirmText)) return;
    setError(null);
    setSectionErrors([]);
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await action(pageId);
        if (result.ok) return setMessage(result.message ?? null);
        setError(result.error);
        if ("sectionErrors" in result) setSectionErrors(result.sectionErrors);
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  }

  return (
    <div className="grid gap-3 rounded-xl border bg-muted/30 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto text-sm">
          {status === "published" && publishedAt ? `Published ${formatter.format(new Date(publishedAt))} (IST)` : "Not published"}
        </p>
        <a href={`/admin/preview/pages/${pageId}`} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline" })}>
          Preview
        </a>
        {canPublish ? (
          <>
            {status === "published" ? (
              <Button type="button" variant="outline" disabled={pending} onClick={() => run(unpublishPageAction, "Take this page off the website?")}>
                Unpublish
              </Button>
            ) : null}
            <Button type="button" disabled={pending} onClick={() => run(publishPageAction, "Publish the current draft to the website?")}>
              {pending ? "Working…" : "Publish"}
            </Button>
          </>
        ) : null}
      </div>
      {error ? (
        <div role="alert" className="text-sm text-destructive">
          <p>{error}</p>
          {sectionErrors.length ? (
            <ul className="mt-1 list-disc pl-5">
              {sectionErrors.map((e) => (
                <li key={e.position}>{e.position ? `Section ${e.position}: ${e.messages.join(" ")}` : e.messages.join(" ")}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {message ? (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      ) : null}
    </div>
  );
}
