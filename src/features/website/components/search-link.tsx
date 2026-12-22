"use client";

import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { withSearch } from "@/features/website/lib/search-params";
import { useUrlSearch } from "@/features/website/lib/use-url-search";

type Props = { href: string; className?: string; children: ReactNode };

function WithDates({ href, ...rest }: Props) {
  return <Link href={withSearch(href, useUrlSearch())} {...rest} />;
}

/** A link that takes the dates and guests in the address along. Until they are read it is the plain link. */
export function SearchLink(props: Props) {
  return (
    <Suspense fallback={<Link {...props} />}>
      <WithDates {...props} />
    </Suspense>
  );
}
