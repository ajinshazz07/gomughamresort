"use client";

import { useState } from "react";
import { formatInr } from "@/shared/lib/money";
import { plural } from "@/shared/lib/format";
import type { Bucket } from "../lib/report";

const H = 220;

/** Top of the scale: a round rupee amount at or above the largest bar. */
function niceTop(minor: number): number {
  const rupees = Math.max(minor / 100, 100);
  const pow = 10 ** Math.floor(Math.log10(rupees));
  const step = [1, 2, 4, 5, 10].find((s) => s * pow >= rupees) ?? 10;
  return step * pow * 100;
}
const short = (minor: number) => {
  const r = minor / 100;
  return r >= 1e7 ? `₹${+(r / 1e7).toFixed(1)}Cr` : r >= 1e5 ? `₹${+(r / 1e5).toFixed(1)}L` : r >= 1e3 ? `₹${+(r / 1e3).toFixed(1)}K` : `₹${r}`;
};

/** Room revenue per day or month. Point at (or tab to) a column for its figures; the same numbers are in the table below it. */
export function RevenueChart({ buckets }: { buckets: Bucket[] }) {
  const [active, setActive] = useState<number | null>(null);
  const top = niceTop(Math.max(...buckets.map((b) => b.revenueMinor), 0));
  const every = Math.ceil(buckets.length / 8);
  const shown = active === null ? null : buckets[active];
  return (
    <div className="grid grid-cols-1 gap-3">
      <p aria-live="polite" className="min-h-5 text-sm">
        {shown ? <><span className="font-semibold">{formatInr(shown.revenueMinor)}</span> <span className="text-muted-foreground">· {shown.label} · {plural(shown.nightsSold, "room night")}</span></> : <span className="text-muted-foreground">Point at or tap a column to see its figures.</span>}
      </p>
      <div className="flex gap-2">
        <div aria-hidden="true" className="relative w-12 shrink-0 text-right text-[11px] text-muted-foreground tabular-nums" style={{ height: H }}>
          {[1, 0.5, 0].map((t) => <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: (1 - t) * H }}>{short(top * t)}</span>)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height: H }} onPointerLeave={() => setActive(null)}>
            {[0, 0.5, 1].map((t) => <span key={t} aria-hidden="true" className="absolute inset-x-0 border-t" style={{ top: t * H }} />)}
            <ul aria-label="Room revenue" className="absolute inset-0 flex items-end">
              {buckets.map((b, i) => (
                <li
                  key={b.label}
                  tabIndex={0}
                  aria-label={`${b.label}: ${formatInr(b.revenueMinor)}, ${plural(b.nightsSold, "room night")}`}
                  onPointerEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className={`flex h-full min-w-0 flex-1 items-end justify-center px-px outline-none focus-visible:ring-2 focus-visible:ring-ring ${active === i ? "bg-accent" : ""}`}
                >
                  <span className="w-full max-w-6 rounded-t bg-primary" style={{ height: b.revenueMinor ? Math.max((b.revenueMinor / top) * H, 2) : 0 }} />
                </li>
              ))}
            </ul>
          </div>
          <div aria-hidden="true" className="mt-2 flex text-[11px] text-muted-foreground">
            {buckets.map((b, i) => <span key={b.label} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">{i % every === 0 ? <span className={(i / every) % 2 ? "hidden sm:inline" : ""}>{b.label}</span> : null}</span>)}
          </div>
        </div>
      </div>
    </div>
  );
}
