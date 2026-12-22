import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { OCCASION_PAGES, occasionPage } from "@/features/website/occasions/content";
import { OccasionForm } from "@/features/website/occasions/occasion-form";

export function generateStaticParams() {
  return OCCASION_PAGES.map((p) => ({ occasion: p.slug }));
}

// An unknown address must be a real 404, so there is no shell to show first.
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/occasions/[occasion]">): Promise<Metadata> {
  const page = occasionPage((await params).occasion);
  return page ? { title: page.title, description: page.intro, alternates: { canonical: `/occasions/${page.slug}` } } : {};
}

export default async function OccasionRoute({ params }: PageProps<"/occasions/[occasion]">) {
  const page = occasionPage((await params).occasion);
  if (!page) notFound();
  return (
    <article className="bg-kr-ivory text-kr-charcoal">
      <div className="mx-auto grid max-w-[1200px] gap-12 px-4 py-12 md:px-6 lg:grid-cols-2 lg:gap-16 lg:py-20">
        <div className="grid content-start gap-6">
          <p className="eyebrow text-kr-secondary">Occasions</p>
          <h1 className="ed-h2">{page.title}</h1>
          <p className="font-kr-label text-sm leading-[1.85] font-light text-kr-charcoal/75 sm:text-[15px]">{page.intro}</p>
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-media bg-kr-sand/30">
            <Image src={page.image.src} alt={page.image.alt} fill preload sizes="(min-width: 1024px) 560px, 100vw" className="object-cover" />
          </div>
          <h2 className="font-kr-wordmark text-2xl">How it works</h2>
          <ol className="divide-y divide-kr-sand border-t border-kr-sand">
            {page.steps.map((s, i) => (
              <li key={s} className="flex gap-4 py-4 font-kr-label text-sm font-light">
                <span className="text-kr-secondary">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        </div>
        <section aria-labelledby="occasion-form-heading" className="grid content-start gap-6">
          <h2 id="occasion-form-heading" className="font-kr-wordmark text-2xl">{page.formTitle}</h2>
          <OccasionForm slug={page.slug} />
        </section>
      </div>
    </article>
  );
}
