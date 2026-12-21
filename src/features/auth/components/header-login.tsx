import { UserIcon } from "@/shared/ui/icons";
import Link from "next/link";
import { getCurrentUser } from "@/features/auth/services/session";

const CLASS = "eyebrow inline-flex min-h-10 items-center gap-2 px-2 text-[0.625rem] whitespace-nowrap transition-opacity hover:opacity-70 sm:min-h-11 sm:text-[0.6875rem]";

/** The visible login control in the header: a user icon on phones, icon and words from `sm` up. Reads the session, so render it inside <Suspense>. */
export async function HeaderLogin() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Link href="/login" className={CLASS} aria-label="Log in">
        <UserIcon className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">Log in</span>
      </Link>
    );
  }
  const name = (user.fullName ?? user.email).split(/[\s@]/)[0] || "Account";
  return (
    <Link href="/account" className={CLASS} aria-label={`${name}: my profile`}>
      <UserIcon className="size-4" aria-hidden="true" />
      <span className="hidden max-w-24 truncate sm:inline">{name}</span>
    </Link>
  );
}

export function HeaderLoginFallback() {
  return (
    <Link href="/login" className={CLASS} aria-label="Log in">
      <UserIcon className="size-4" aria-hidden="true" />
      <span className="hidden sm:inline">Log in</span>
    </Link>
  );
}
