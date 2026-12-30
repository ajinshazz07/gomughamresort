"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { withSearch } from "@/features/website/lib/search-params";
import { useUrlSearch } from "@/features/website/lib/use-url-search";

type Props = { className?: string; children: ReactNode; "data-book-cta"?: boolean };

const SECTION = "/#accommodation";

function StayLink({ href, className, children, ...rest }: Props & { href: string }) {
  const pathname = usePathname();
  return (
    <Link
      href={href}
      className={className}
      onClick={(e) => {
        if (pathname !== "/") return;
        const section = document.getElementById("accommodation");
        if (!section) return;
        e.preventDefault();
        section.scrollIntoView({ behavior: "smooth", block: "start" });
        history.replaceState(null, "", href);
      }}
      {...rest}
    >
      {children}
    </Link>
  );
}

function WithDates(props: Props) {
  return <StayLink href={withSearch(SECTION, useUrlSearch())} {...props} />;
}

/**
 * Takes the visitor to the accommodation section of the home page, keeping any dates and guests in the address.
 * On the home page itself the address may already end in #accommodation, and Next.js does not scroll when the hash
 * has not changed, so scroll to the section here.
 */
export function BookStayLink(props: Props) {
  return (
    <Suspense fallback={<StayLink href={SECTION} {...props} />}>
      <WithDates {...props} />
    </Suspense>
  );
}
