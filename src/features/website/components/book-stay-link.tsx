"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Takes the visitor to the accommodation section of the home page. On the home page itself the address may already
 * end in #accommodation, and Next.js does not scroll when the hash has not changed, so scroll to the section here.
 */
export function BookStayLink({ className, children, ...rest }: { className?: string; children: ReactNode; "data-book-cta"?: boolean }) {
  const pathname = usePathname();
  return (
    <Link
      href="/#accommodation"
      className={className}
      onClick={(e) => {
        if (pathname !== "/") return;
        const section = document.getElementById("accommodation");
        if (!section) return;
        e.preventDefault();
        section.scrollIntoView({ behavior: "smooth", block: "start" });
        history.replaceState(null, "", "/#accommodation");
      }}
      {...rest}
    >
      {children}
    </Link>
  );
}
