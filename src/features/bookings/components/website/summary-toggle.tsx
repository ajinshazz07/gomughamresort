"use client";

import { useId, useState, type ReactNode } from "react";
import { CaretDownIcon, CaretUpIcon } from "@/shared/ui/icons";

/** On phones the booking summary folds away behind this button; on wide screens it is always open. */
export function SummaryToggle({ total, children }: { total: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const Caret = open ? CaretUpIcon : CaretDownIcon;
  return (
    <>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-3 text-left text-sm font-medium lg:hidden">
        <span className="inline-flex items-center gap-2"><Caret className="size-4" aria-hidden="true" />{open ? "Hide" : "Show"} booking summary</span>
        <span className="font-semibold">{total}</span>
      </button>
      <div id={id} className={`${open ? "grid" : "hidden"} gap-5 lg:grid`}>{children}</div>
    </>
  );
}
