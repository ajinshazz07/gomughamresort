"use client";

import type { FocusEvent, ReactNode } from "react";

/** Chrome leaves a partly visible link where it is on focus, so bring its whole card into the swipe row ourselves. */
function showFocusedCard(e: FocusEvent<HTMLDivElement>) {
  // keyboard only: scrolling under a finger or mouse would move the link before the click lands
  if (!e.target.matches(":focus-visible")) return;
  const card = e.target.closest("article");
  if (!card) return;
  const row = e.currentTarget;
  // after the browser's own focus scrolling and re-snapping, which would otherwise undo this
  requestAnimationFrame(() => {
    const left = card.getBoundingClientRect().left - row.getBoundingClientRect().left - parseFloat(getComputedStyle(row).paddingLeft);
    if (Math.abs(left) > 1) row.scrollBy({ left });
  });
}

export function CardRow({ className, children }: { className: string; children: ReactNode }) {
  return <div className={className} onFocus={showFocusedCard}>{children}</div>;
}
