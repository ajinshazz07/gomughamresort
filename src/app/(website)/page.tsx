import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="text-4xl font-semibold tracking-tight">Kovalam Resort</h1>
      <p className="text-muted-foreground">Beachside stays in Kovalam, Kerala. Online booking is coming soon.</p>
      <div className="flex gap-3">
        <Link href="/login" className={buttonVariants({ size: "lg" })}>
          Login
        </Link>
        <Link href="/register" className={buttonVariants({ size: "lg", variant: "outline" })}>
          Create account
        </Link>
      </div>
    </main>
  );
}
