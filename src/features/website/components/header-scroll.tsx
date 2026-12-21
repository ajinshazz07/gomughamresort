"use client";

import { useEffect } from "react";

/** Marks the site header once the page has scrolled, so the transparent header over the hero can turn solid. */
export function HeaderScroll() {
  useEffect(() => {
    const header = document.querySelector<HTMLElement>("[data-site-header]");
    if (!header) return;
    // Two thresholds (not one) so the state cannot flip back and forth around a single scroll position.
    const update = () => {
      const y = window.scrollY;
      if (y > 60) header.setAttribute("data-scrolled", "");
      else if (y < 20) header.removeAttribute("data-scrolled");
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return null;
}
