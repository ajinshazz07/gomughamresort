"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** Minutes and seconds left on the hold; when it runs out the page reloads and shows the expired message. */
export function HoldCountdown({ expiresAt }: { expiresAt: string }) {
  const router = useRouter();
  const end = Date.parse(expiresAt);
  const [left, setLeft] = useState(() => Math.max(0, Math.round((end - Date.now()) / 1000)));

  useEffect(() => {
    const id = setInterval(() => {
      const s = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        clearInterval(id);
        router.refresh();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [end, router]);

  return (
    <span role="timer" aria-live="off" aria-label="Time left" suppressHydrationWarning className="font-mono tabular-nums">
      {mmss(left)}
    </span>
  );
}
