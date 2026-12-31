"use client";

import { useEffect, useState } from "react";

/** Section links that stay under the header; the section being read is underlined. */
export function RoomTabs({ tabs }: { tabs: { id: string; label: string }[] }) {
  const [active, setActive] = useState(tabs[0]?.id);

  useEffect(() => {
    const update = () => {
      // The current section is the last one whose top has passed under the header and this bar.
      const line = (document.querySelector<HTMLElement>("[data-site-header]")?.offsetHeight ?? 0) + 80;
      let current = tabs[0]?.id;
      for (const t of tabs) if ((document.getElementById(t.id)?.getBoundingClientRect().top ?? Infinity) <= line) current = t.id;
      setActive(current);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [tabs]);

  return (
    <nav aria-label="Room sections" className="sticky top-(--header-h) z-10 flex gap-7 overflow-x-auto border-b bg-kr-surface [scrollbar-width:none]">
      {tabs.map((t) => (
        <a key={t.id} href={`#${t.id}`} aria-current={active === t.id ? "location" : undefined} className="border-b-2 border-transparent py-3 text-sm font-medium whitespace-nowrap text-muted-foreground aria-[current]:border-kr-primary aria-[current]:text-foreground">
          {t.label}
        </a>
      ))}
    </nav>
  );
}
