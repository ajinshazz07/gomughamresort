"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, CircleIcon, CircleNotchIcon, WarningCircleIcon } from "@/shared/ui/icons";
import { bookingSnapshotAction } from "@/app/(website)/my-bookings/[reference]/status-actions";
import { progressSteps, shouldWatch, type Snapshot, type StepState } from "@/features/bookings/lib/progress";

const POLL_MS = 4000;
const SLOW_POLL_MS = 10000;
const SLOW_AFTER_MS = 60_000;
const GIVE_UP_MS = 15 * 60_000;

const ICON: Record<StepState, typeof CheckIcon> = { done: CheckIcon, current: CircleNotchIcon, todo: CircleIcon, problem: WarningCircleIcon };
const COLOUR: Record<StepState, string> = {
  done: "bg-primary text-primary-foreground",
  current: "border-2 border-primary text-primary",
  todo: "border text-muted-foreground",
  problem: "bg-destructive text-white",
};

const same = (a: Snapshot, b: Snapshot) => a.status === b.status && a.payment === b.payment && a.refund === b.refund;

/**
 * The booking's progress as a short list of steps. While a payment or refund is awaited it asks the server for the
 * status every few seconds (the Razorpay webhook updates it) and refreshes the page the moment something changes.
 * The page gives it a `key` made from the status, so fresh server data remounts it with the new starting point.
 */
export function BookingProgress({ bookingId, initial }: { bookingId: string; initial: Snapshot }) {
  const router = useRouter();
  const [snap, setSnap] = useState(initial);
  const last = useRef(initial);

  const check = useCallback(async () => {
    const next = await bookingSnapshotAction(bookingId);
    if (!next || same(next, last.current)) return;
    last.current = next;
    setSnap(next);
    router.refresh(); // the full page (amounts, buttons, messages) follows the new status
  }, [bookingId, router]);

  const watching = shouldWatch(snap);
  useEffect(() => {
    if (!watching) return;
    const startedAt = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      const waited = Date.now() - startedAt;
      if (waited > GIVE_UP_MS) return;
      if (!document.hidden) await check();
      if (!stopped) timer = setTimeout(tick, waited > SLOW_AFTER_MS ? SLOW_POLL_MS : POLL_MS);
    };
    timer = setTimeout(tick, POLL_MS);
    const onVisible = () => {
      if (!document.hidden) void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [watching, check]);

  const steps = progressSteps(snap);
  return (
    <section aria-label="Booking progress" className="grid gap-3">
      <ol className="grid gap-3">
        {steps.map((s) => {
          const Icon = ICON[s.state];
          return (
            <li key={s.key} className="flex items-start gap-3" aria-current={s.state === "current" ? "step" : undefined}>
              <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${COLOUR[s.state]}`}>
                <Icon weight={s.state === "done" ? "bold" : "regular"} className={`size-4 ${s.state === "current" ? "motion-safe:animate-spin" : ""}`} aria-hidden="true" />
              </span>
              <span className="grid gap-0.5 text-sm">
                <span className={s.state === "todo" ? "text-muted-foreground" : "font-medium"}>{s.label}</span>
                {s.detail ? <span className="text-muted-foreground">{s.detail}</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
      <p role="status" aria-live="polite" className="sr-only">
        {steps.find((s) => s.state === "current" || s.state === "problem")?.label ?? steps.at(-1)?.label}
      </p>
    </section>
  );
}
