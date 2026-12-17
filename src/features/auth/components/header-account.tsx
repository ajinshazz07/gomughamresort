import Link from "next/link";
import { signOut } from "@/app/actions/sign-out";
import { getCurrentUser } from "@/features/auth/services/session";

/** Request-bound (reads the session): render inside <Suspense> so the header stays static. */
export async function HeaderAccount() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Link href="/login" className="text-sm font-medium">
        Login
      </Link>
    );
  }
  return (
    <div className="flex items-center gap-4 text-sm font-medium">
      <Link href="/account">My profile</Link>
      <Link href="/my-bookings">My bookings</Link>
      <form action={signOut.bind(null, "/")}>
        <button type="submit" className="font-medium">
          Sign out
        </button>
      </form>
    </div>
  );
}
