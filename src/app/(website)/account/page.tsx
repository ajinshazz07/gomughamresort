import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/actions/sign-out";
import { requireCustomer } from "@/features/auth/services/session";
import { Button } from "@/shared/ui/button";

export const metadata: Metadata = { title: "My profile", robots: { index: false } };

const NOT_SET = "Not added";

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 border-b py-4 sm:grid-cols-[10rem_1fr] sm:items-center">
      <dt className="eyebrow text-muted-foreground">{label}</dt>
      <dd className="break-words">{value}</dd>
    </div>
  );
}

/** Read-only for now. Editing name, phone and password comes later. */
async function Profile() {
  const user = await requireCustomer("/account");
  const memberSince = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" })
    : NOT_SET;

  return (
    <>
      <dl aria-label="Your profile" className="mt-8 border-t">
        <Field label="Name" value={user.fullName || NOT_SET} />
        <Field label="Email" value={user.email} />
        <Field label="Phone" value={user.phone || NOT_SET} />
        <Field label="Member since" value={memberSince} />
      </dl>
      <div className="mt-8 flex flex-wrap items-center gap-4">
        <Link href="/my-bookings" className="text-sm underline underline-offset-4">
          My bookings
        </Link>
        <form action={signOut.bind(null, "/")}>
          <Button type="submit" variant="outline">
            Sign out
          </Button>
        </form>
      </div>
    </>
  );
}

export default function AccountPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-12">
      <h1 className="wordmark text-2xl leading-tight md:text-4xl">My profile</h1>
      <Suspense fallback={<p className="mt-4 text-sm text-muted-foreground">Loading your profile…</p>}>
        <Profile />
      </Suspense>
    </div>
  );
}
