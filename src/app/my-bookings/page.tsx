import type { Metadata } from "next";
import { Suspense } from "react";
import { requireCustomer } from "@/services/auth/session";
import { signOut } from "@/app/actions/sign-out";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "My bookings" };

async function AccountBar() {
  const user = await requireCustomer("/my-bookings");
  return (
    <div className="flex items-center justify-between gap-4">
      <p className="text-sm text-muted-foreground">Signed in as {user.fullName ?? user.email}</p>
      <form action={signOut.bind(null, "/")}>
        <Button type="submit" variant="outline">
          Sign out
        </Button>
      </form>
    </div>
  );
}

export default function MyBookingsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-12">
      <h1 className="text-2xl font-semibold">My bookings</h1>
      <div className="mt-2 min-h-9">
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading your account…</p>}>
          <AccountBar />
          <p className="mt-10 rounded-lg border p-6 text-center text-muted-foreground">You have no bookings yet.</p>
        </Suspense>
      </div>
    </main>
  );
}
