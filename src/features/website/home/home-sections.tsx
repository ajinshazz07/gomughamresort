import { EnquiryForm } from "@/features/contact/components/enquiry-form";
import { EnvelopeSimpleIcon, MapPinIcon, PhoneIcon, WhatsappLogoIcon } from "@/shared/ui/icons";
import Image from "next/image";
import Link from "next/link";
import { ABOUT, DINING, POLICY, PRINCIPLES, WELLNESS } from "./content";
import { AvailabilityBar } from "./availability-bar";
import { pickImage, type SiteImages } from "../lib/site-images";

const wrap = "mx-auto max-w-[1200px] px-4 md:px-6";
const eyebrow = "eyebrow text-kr-secondary";

export function AboutSection() {
  return (
    <section id="about" aria-labelledby="about-heading" className="bg-kr-ivory pt-28 pb-20 text-kr-charcoal md:py-28">
      <div className={wrap}>
        <div className="mx-auto max-w-3xl text-center">
          <p className={eyebrow}>{ABOUT.eyebrow}</p>
          <h2 id="about-heading" className="ed-h2 mt-4">{ABOUT.title}</h2>
          <div className="mx-auto my-8 h-px w-12 bg-kr-secondary" aria-hidden="true" />
          <div className="space-y-5 font-kr-label text-[15px] leading-[1.9] font-light text-kr-charcoal/80 md:text-base">
            {ABOUT.paragraphs.map((p) => <p key={p}>{p}</p>)}
          </div>
        </div>
        <dl className="mx-auto mt-14 grid max-w-5xl grid-cols-2 border-t border-kr-sand pt-10 md:mt-16 md:grid-cols-4 md:pt-12">
          {ABOUT.facts.map((f) => (
            <div key={f.label} className="min-w-0 px-4 py-4 text-center md:border-l md:border-kr-sand md:first:border-l-0">
              <dt className="ed-h3">{f.value}</dt>
              <dd className="eyebrow mt-2 text-[0.625rem] tracking-[0.2em] break-words text-kr-charcoal/60">{f.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function DiningSection({ images }: { images?: SiteImages }) {
  const photo = pickImage(images, "dining", DINING.image);
  return (
    <section id="dining" aria-labelledby="dining-heading" className="bg-kr-forest py-20 text-kr-ivory md:py-28">
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-12 px-4 md:px-6 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-5">
          <p className="eyebrow mb-3 text-kr-sand">{DINING.eyebrow}</p>
          <h2 id="dining-heading" className="ed-h2">{DINING.title}</h2>
          <div className="my-7 h-px w-12 bg-kr-sand" aria-hidden="true" />
          <div className="space-y-4 font-kr-label text-sm leading-[1.85] font-light text-kr-ivory/85 sm:text-[15px]">
            {DINING.paragraphs.map((p) => <p key={p}>{p}</p>)}
          </div>
          <dl className="mt-8 grid grid-cols-2 gap-6 border-t border-kr-ivory/15 pt-6 font-kr-label text-xs">
            {DINING.hours.map((h) => (
              <div key={h.label}>
                <dt className="text-[10px] tracking-[0.2em] text-kr-sand uppercase">{h.label}</dt>
                <dd className="mt-1.5 text-kr-ivory/90">{h.time}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="lg:col-span-7">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-media border border-kr-ivory/15">
            <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 1024px) 700px, 100vw" className="object-cover" />
          </div>
        </div>
      </div>
    </section>
  );
}

export function WellnessSection({ images }: { images?: SiteImages }) {
  const photo = pickImage(images, "wellness", WELLNESS.image);
  return (
    <section id="wellness" aria-labelledby="wellness-heading" className="bg-kr-ivory py-20 text-kr-charcoal md:py-28">
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-12 px-4 md:px-6 lg:grid-cols-12 lg:gap-16">
        <figure className="order-2 lg:order-1 lg:col-span-6">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-media bg-kr-sand/30">
            <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 1024px) 600px, 100vw" className="object-cover" />
          </div>
          <figcaption className="mt-3 text-[11px] tracking-[0.14em] text-kr-charcoal/60 uppercase">{WELLNESS.image.caption}</figcaption>
        </figure>
        <div className="order-1 lg:order-2 lg:col-span-6">
          <p className="eyebrow mb-3 text-kr-secondary">{WELLNESS.eyebrow}</p>
          <h2 id="wellness-heading" className="ed-h2">{WELLNESS.title}</h2>
          <p className="mt-4 font-kr-label text-sm leading-[1.85] font-light text-kr-charcoal/75 sm:text-[15px]">{WELLNESS.text}</p>
          <ul className="mt-8 divide-y divide-kr-sand border-t border-kr-sand">
            {WELLNESS.items.map((w) => (
              <li key={w.title} className="py-5">
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="font-kr-wordmark text-xl sm:text-2xl">{w.title}</h3>
                  <span className="eyebrow shrink-0 text-[10px] tracking-[0.2em] text-kr-secondary">{w.length}</span>
                </div>
                <p className="mt-2 font-kr-label text-sm leading-relaxed font-light text-kr-charcoal/75">{w.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function PrinciplesSection() {
  return (
    <section aria-labelledby="principles-heading" className="bg-kr-mint/60 py-24 text-kr-charcoal">
      <div className={wrap}>
        <p className={eyebrow}>{PRINCIPLES.eyebrow}</p>
        <h2 id="principles-heading" className="ed-h2 mt-4 max-w-2xl">{PRINCIPLES.title}</h2>
        <ol className="mt-12 grid gap-8 md:grid-cols-3">
          {PRINCIPLES.items.map((p) => (
            <li key={p.n} className="border-t border-kr-charcoal/25 pt-5">
              <p className="eyebrow text-[0.625rem] text-kr-secondary">{p.n}</p>
              <h3 className="ed-h3 mt-2">{p.title}</h3>
              <p className="mt-3 font-kr-label text-sm leading-relaxed font-light text-kr-charcoal/75">{p.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function sentences(text: string): string[] {
  return text.split(/(?<=\.)\s+/).map((t) => t.trim()).filter(Boolean);
}

export function PolicySection() {
  return (
    <section id="resort-policy" aria-labelledby="policy-heading" className="bg-kr-sky/50 py-20 text-kr-charcoal md:py-28">
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-start gap-12 px-4 md:px-6 lg:grid-cols-12 lg:gap-16">
        <div className="lg:sticky lg:top-32 lg:col-span-4">
          <p className="eyebrow mb-3 text-kr-secondary">{POLICY.eyebrow}</p>
          <h2 id="policy-heading" className="ed-h2">{POLICY.title}</h2>
          <p className="mt-4 font-kr-label text-sm leading-[1.85] font-light text-kr-charcoal/75 sm:text-[15px]">{POLICY.intro}</p>
          <dl className="mt-8 divide-y divide-kr-charcoal/15 border-t border-kr-charcoal/15 font-kr-label text-xs">
            {POLICY.facts.map((f) => (
              <div key={f.label} className="flex items-baseline justify-between gap-4 py-3.5">
                <dt className="text-[10px] tracking-[0.2em] text-kr-charcoal/60 uppercase">{f.label}</dt>
                <dd className="text-right font-medium">{f.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:col-span-8 lg:gap-8">
          {POLICY.rules.map((r) => (
            <article key={r.n} className="rounded-card border border-kr-sand bg-kr-ivory p-6 sm:p-8">
              <div className="flex items-baseline justify-between gap-4 border-b border-kr-sand pb-4">
                <span className="text-[10px] font-medium tracking-[0.22em] text-kr-secondary uppercase">{r.group}</span>
                <span className="text-[11px] tracking-[0.2em] text-kr-charcoal/60">{r.n}</span>
              </div>
              <h3 className="mt-4 font-kr-wordmark text-2xl">{r.title}</h3>
              <ul className="mt-5 space-y-3 font-kr-label text-xs leading-relaxed font-light text-kr-charcoal/75 sm:text-[13px]">
                {sentences(r.text).map((t) => (
                  <li key={t} className="flex items-start gap-3"><span className="mt-2.5 h-px w-2.5 shrink-0 bg-kr-secondary" aria-hidden="true" /><span>{t}</span></li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export type ContactDetails = {
  resortName: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  checkIn: string;
  checkOut: string;
  mapsUrl: string;
};

export function ContactSection({ resortName, phone, whatsapp, email, address, checkIn, checkOut, mapsUrl }: ContactDetails) {
  const waDigits = whatsapp.replace(/\D/g, "");
  return (
    <>
      <section id="contact" aria-labelledby="contact-heading" className="bg-kr-ivory py-20 text-kr-charcoal md:py-28">
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-start gap-12 px-4 md:px-6 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-6">
            <p className="eyebrow mb-3 text-kr-secondary">Destination & arrivals</p>
            <h2 id="contact-heading" className="ed-h2">Kovalam, Kerala</h2>
            <p className="mt-4 max-w-[520px] font-kr-label text-sm leading-[1.85] font-light text-kr-charcoal/75 sm:text-[15px]">
              Gomugham sits on the Kovalam coast, a short drive from Thiruvananthapuram airport and a short walk from the lighthouse beach.
            </p>
            <dl className="mt-8 divide-y divide-kr-sand border-t border-kr-sand font-kr-label text-xs sm:text-sm">
              <div className="flex items-baseline justify-between gap-4 py-4"><dt className="text-[11px] tracking-[0.16em] text-kr-charcoal/60 uppercase">Thiruvananthapuram airport</dt><dd className="text-right font-medium">About 16 km</dd></div>
              <div className="flex items-baseline justify-between gap-4 py-4"><dt className="text-[11px] tracking-[0.16em] text-kr-charcoal/60 uppercase">Lighthouse beach</dt><dd className="text-right font-medium">A short walk</dd></div>
              {checkIn || checkOut ? (
                <div className="flex items-baseline justify-between gap-4 py-4"><dt className="text-[11px] tracking-[0.16em] text-kr-charcoal/60 uppercase">Check-in / check-out</dt><dd className="text-right font-medium">{checkIn || "—"} / {checkOut || "—"}</dd></div>
              ) : null}
            </dl>
          </div>
          <div className="rounded-card border border-kr-sand bg-white p-7 sm:p-10 lg:col-span-6">
            <p className="eyebrow text-kr-secondary">Find us</p>
            <p className="mt-1 border-b border-kr-sand pb-5 font-kr-wordmark text-2xl">{resortName}</p>
            <ul className="mt-6 space-y-5 font-kr-label text-sm">
              {address ? <li className="flex items-start gap-3"><MapPinIcon className="mt-0.5 size-4 shrink-0 text-kr-secondary" aria-hidden="true" /><p className="font-light whitespace-pre-line text-kr-charcoal/80">{address}</p></li> : null}
              {phone ? <li className="flex items-center gap-3"><PhoneIcon className="size-4 shrink-0 text-kr-secondary" aria-hidden="true" /><a className="transition-colors hover:text-kr-forest" href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a></li> : null}
              {waDigits ? <li className="flex items-center gap-3"><WhatsappLogoIcon className="size-4 shrink-0 text-kr-secondary" aria-hidden="true" /><a className="transition-colors hover:text-kr-forest" href={`https://wa.me/${waDigits}`} target="_blank" rel="noopener noreferrer">WhatsApp {whatsapp}</a></li> : null}
              {email ? <li className="flex items-center gap-3"><EnvelopeSimpleIcon className="size-4 shrink-0 text-kr-secondary" aria-hidden="true" /><a className="transition-colors hover:text-kr-forest" href={`mailto:${email}`}>{email}</a></li> : null}
            </ul>
            {!address && !phone && !waDigits && !email ? (
              <p className="mt-6 font-kr-label text-sm leading-relaxed font-light text-kr-charcoal/75">Send us a message below and we will get back to you.</p>
            ) : null}
            {mapsUrl || email ? (
              <div className="mt-8 flex flex-wrap gap-3">
                {mapsUrl ? <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-kr-forest px-6 py-3.5 text-[11px] font-medium tracking-[0.2em] text-kr-ivory uppercase transition-colors hover:bg-kr-charcoal">Open directions</a> : null}
                {email ? <a href={`mailto:${email}?subject=${encodeURIComponent("Airport transfer enquiry")}`} className="rounded-full border border-kr-charcoal/35 px-6 py-3.5 text-[11px] font-medium tracking-[0.2em] uppercase transition-colors hover:border-kr-charcoal">Arrange a transfer</a> : null}
              </div>
            ) : null}
          </div>
          <div className="rounded-card border border-kr-sand bg-kr-peach/50 p-7 sm:p-10 lg:col-span-12">
            <div className="grid gap-8 lg:grid-cols-[4fr_8fr] lg:gap-14">
              <div>
                <p className={eyebrow}>Write to us</p>
                <h3 className="ed-h3 mt-4">Send an enquiry</h3>
                <p className="mt-3 font-kr-label text-sm leading-relaxed font-light text-kr-charcoal/75">Tell us your dates and we will reply by phone, email or WhatsApp.</p>
              </div>
              <EnquiryForm resortName={resortName} whatsapp={whatsapp} />
            </div>
          </div>
        </div>
      </section>
      <section aria-labelledby="reserve-heading" className="bg-kr-forest py-24 text-kr-ivory">
        <div className={wrap}>
          <p className="eyebrow text-kr-ivory/70">Direct reservations</p>
          <h2 id="reserve-heading" className="ed-h2 mt-4 max-w-2xl">Begin Your Quiet Escape</h2>
          <p className="mt-4 max-w-xl font-kr-label text-[15px] leading-relaxed font-light text-kr-ivory/80">Choose your dates and we will show the rooms that are free, with the full price before you pay.</p>
          <div className="mt-10"><AvailabilityBar id="reserve" onDark/></div>
          <p className="mt-6 font-kr-label text-sm text-kr-ivory/70">Questions first? <Link href="/book" className="underline underline-offset-4">Open the booking page</Link>.</p>
        </div>
      </section>
    </>
  );
}
