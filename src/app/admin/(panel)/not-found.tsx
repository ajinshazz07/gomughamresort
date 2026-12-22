import Link from "next/link";

export default function AdminNotFound() {
  return (
    <div className="grid gap-3 py-16 text-center">
      <h1 className="text-xl font-semibold">Not found</h1>
      <p className="text-sm text-muted-foreground">That record doesn&apos;t exist, or has been removed.</p>
      <Link href="/admin/dashboard" className="text-sm font-medium underline underline-offset-4">Back to the dashboard</Link>
    </div>
  );
}
