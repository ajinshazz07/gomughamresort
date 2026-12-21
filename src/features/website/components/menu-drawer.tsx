"use client";

import { ListIcon, XIcon } from "@/shared/ui/icons";
import { useEffect, useState, type ReactNode } from "react";

/** The MENU button on the left of the header and the full-height panel it opens. The links are passed in from the server header. */
export function MenuDrawer({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="site-menu" aria-label="Menu" className="eyebrow inline-flex items-center gap-3 py-2">
        <ListIcon className="size-4" aria-hidden="true" />
        <span className="hidden min-[400px]:inline">Menu</span>
      </button>
      {open ? (
        <div id="site-menu" role="dialog" aria-modal="true" aria-label="Menu" className="fixed inset-0 z-50 flex bg-kr-ink/60" onClick={() => setOpen(false)}>
          <div className="flex h-full w-full max-w-sm flex-col gap-8 bg-kr-forest px-8 py-8 text-kr-ivory" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setOpen(false)} className="eyebrow inline-flex items-center gap-3 self-start py-2">
              <XIcon className="size-4" aria-hidden="true" />
              Close
            </button>
            <div onClick={() => setOpen(false)} className="flex flex-col gap-6">{children}</div>
          </div>
        </div>
      ) : null}
    </>
  );
}
