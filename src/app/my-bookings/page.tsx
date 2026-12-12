import { requireCustomer } from "@/services/auth/session";
import { signOut } from "@/app/actions/sign-out";
import { Button } from "@/components/ui/button";

export default async function MyBookingsPage() {
  const user = await requireCustomer("/my-bookings");

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">My bookings</h1>
          <p className="text-sm text-muted-foreground">Signed in as {user.fullName ?? user.email}</p>
        </div>
        <form action={signOut.bind(null, "/")}>
          <Button type="submit" variant="outline">
            Sign out
          </Button>
        </form>
      </div>
      <p className="mt-10 rounded-lg border p-6 text-center text-muted-foreground">You have no bookings yet.</p>
    </main>
  );
}
