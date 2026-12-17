"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

type Ctx = { unsaved: Map<string, number>; report: (id: string, position: number, dirty: boolean) => void };

const UnsavedContext = createContext<Ctx | null>(null);

/** Tracks which sections on the page editor have edits that are not saved yet. */
export function UnsavedSectionsProvider({ children }: { children: ReactNode }) {
  const [unsaved, setUnsaved] = useState<Map<string, number>>(new Map());

  const report = useCallback((id: string, position: number, dirty: boolean) => {
    setUnsaved((current) => {
      if (!dirty && !current.has(id)) return current;
      if (dirty && current.get(id) === position) return current;
      const next = new Map(current);
      if (dirty) next.set(id, position);
      else next.delete(id);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!unsaved.size) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const value = useMemo(() => ({ unsaved, report }), [unsaved, report]);
  return <UnsavedContext.Provider value={value}>{children}</UnsavedContext.Provider>;
}

export function useReportUnsaved(id: string, position: number, dirty: boolean) {
  const ctx = useContext(UnsavedContext);
  const report = ctx?.report;
  useEffect(() => {
    report?.(id, position, dirty);
  }, [report, id, position, dirty]);
  useEffect(() => () => report?.(id, position, false), [report, id, position]);
}

/** Positions (1-based) of sections with unsaved edits, in order. */
export function useUnsavedPositions(): number[] {
  const ctx = useContext(UnsavedContext);
  return ctx ? [...ctx.unsaved.values()].sort((a, b) => a - b) : [];
}

export function unsavedMessage(positions: number[]): string {
  const list = positions.length === 1 ? `section ${positions[0]}` : `sections ${positions.slice(0, -1).join(", ")} and ${positions.at(-1)}`;
  return `Save or undo the changes in ${list} before publishing.`;
}
