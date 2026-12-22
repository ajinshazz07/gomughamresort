import Link from "next/link";

export default function NotFound() {
  return (
    <section className="mx-auto grid max-w-xl justify-items-center gap-5 px-6 py-24 text-center">
      <h1 className="ed-h2">Page not found</h1>
      <p className="font-kr-label text-sm leading-relaxed font-light">The address may be mistyped, or the page has moved.</p>
      <Link href="/" className="eyebrow inline-flex min-h-11 items-center rounded-full border border-current px-6 text-[0.6875rem]">Back to home</Link>
    </section>
  );
}
