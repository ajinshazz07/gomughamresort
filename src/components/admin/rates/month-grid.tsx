import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { dayLabel, leadingBlanks, monthLabel, shiftMonth } from "./day-label";

const HEADINGS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** A Monday-first month calendar. Each day is a list item named like "Wed 17 Feb 2027". */
export function MonthGrid<T extends { date: string }>({
  month, days, title, hrefFor, renderDay, highlight,
}: {
  month: string;
  days: T[];
  title: string;
  hrefFor: (month: string) => string;
  renderDay: (day: T) => ReactNode;
  highlight?: (day: T) => boolean;
}) {
  const blanks = days.length ? leadingBlanks(days[0].date) : 0;
  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto font-medium">{title} — {monthLabel(month)}</h3>
        <Link href={hrefFor(shiftMonth(month, -1))} className={buttonVariants({ variant: "outline", size: "sm" })}>Previous month</Link>
        <Link href={hrefFor(shiftMonth(month, 1))} className={buttonVariants({ variant: "outline", size: "sm" })}>Next month</Link>
      </div>
      <div className="overflow-x-auto">
        <div className="min-w-[42rem]">
          <div aria-hidden className="grid grid-cols-7 gap-1 pb-1 text-center text-xs text-muted-foreground">
            {HEADINGS.map((h) => <div key={h}>{h}</div>)}
          </div>
          <ul aria-label={`${title} for ${monthLabel(month)}`} className="grid grid-cols-7 gap-1">
            {Array.from({ length: blanks }, (_, i) => <li key={`blank-${i}`} aria-hidden />)}
            {days.map((d) => (
              <li
                key={d.date}
                aria-label={dayLabel(d.date)}
                className={`grid min-h-20 content-start gap-0.5 rounded-md border p-1.5 text-xs ${highlight?.(d) ? "border-destructive/50 bg-destructive/5" : ""}`}
              >
                <span aria-hidden className="text-muted-foreground">{Number(d.date.slice(8))}</span>
                {renderDay(d)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
