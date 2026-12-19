import { EnquiryForm } from "@/features/contact/components/enquiry-form";
import Link from "next/link";
import { ABOUT, DINING, EXPERIENCES, POLICY, PRINCIPLES, WELLNESS } from "./content";
import { AvailabilityBar } from "./availability-bar";

const wrap = "mx-auto max-w-[1200px] px-4 md:px-6";
const eyebrow = "eyebrow text-kr-secondary";

export function AboutSection() {
  return (
    <section id="about" aria-labelledby="about-heading" className="bg-kr-ivory py-24 text-kr-charcoal">
      <div className={`${wrap} grid gap-12 lg:grid-cols-[1.1fr_1fr]`}>
        <div>
          <p className={eyebrow}>{ABOUT.eyebrow}</p>
          <h2 id="about-heading" className="ed-h2 mt-4">{ABOUT.title}</h2>
          <div className="mt-6 space-y-4 font-kr-label text-[15px] leading-relaxed font-light text-kr-charcoal/80">
            {ABOUT.paragraphs.map((p) => <p key={p}>{p}</p>)}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-px self-end bg-kr-sand">
          {ABOUT.facts.map((f) => (
            <div key={f.label} className="min-w-0 bg-kr-ivory p-4 sm:p-6">
              <dt className="ed-h3">{f.value}</dt>
              <dd className="eyebrow mt-2 text-[0.625rem] tracking-[0.2em] break-words text-kr-charcoal/60">{f.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function ExperiencesSection() {
  return (
    <section id="experiences" aria-labelledby="experiences-heading" className="bg-kr-sand/40 py-24 text-kr-charcoal">
      <div className={wrap}>
        <p className={eyebrow}>{EXPERIENCES.eyebrow}</p>
        <h2 id="experiences-heading" className="ed-h2 mt-4 max-w-2xl">{EXPERIENCES.title}</h2>
        <p className="mt-4 max-w-xl font-kr-label text-[15px] leading-relaxed font-light text-kr-charcoal/80">{EXPERIENCES.intro}</p>
        <ul className="mt-12 grid gap-px bg-kr-sand sm:grid-cols-2 lg:grid-cols-4">
          {EXPERIENCES.items.map((e, i) => (
            <li key={e.title} className="bg-kr-ivory p-7">
              <p className="eyebrow text-[0.625rem] text-kr-secondary">0{i + 1}</p>
              <h3 className="ed-h3 mt-3">{e.title}</h3>
              <p className="mt-3 font-kr-label text-sm leading-relaxed font-light text-kr-charcoal/75">{e.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function DiningSection() {
  return (
    <section id="dining" aria-labelledby="dining-heading" className="bg-kr-charcoal py-24 text-kr-ivory">
      <div className={`${wrap} grid gap-12 lg:grid-cols-2`}>
        <div>
          <p className="eyebrow text-kr-ivory/70">{DINING.eyebrow}</p>
          <h2 id="dining-heading" className="ed-h2 mt-4">{DINING.title}</h2>
          <p className="mt-6 max-w-xl font-kr-label text-[15px] leading-relaxed font-light text-kr-ivory/80">{DINING.text}</p>
        </div>
        <ul className="grid gap-px self-center bg-white/15">
          {DINING.hours.map((h) => (
            <li key={h.label} className="flex items-baseline justify-between gap-6 bg-kr-charcoal px-6 py-6">
              <span className="ed-h3">{h.label}</span>
              <span className="eyebrow text-kr-ivory/75">{h.time}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function WellnessSection() {
  return (
    <section id="wellness" aria-labelledby="wellness-heading" className="bg-kr-ivory py-24 text-kr-charcoal">
      <div className={wrap}>
        <p className={eyebrow}>{WELLNESS.eyebrow}</p>
        <h2 id="wellness-heading" className="ed-h2 mt-4">{WELLNESS.title}</h2>
        <p className="mt-4 max-w-xl font-kr-label text-[15px] leading-relaxed font-light text-kr-charcoal/80">{WELLNESS.text}</p>
        <ul className="mt-12 grid gap-px bg-kr-sand md:grid-cols-3">
          {WELLNESS.items.map((w) => (
            <li key={w.title} className="bg-kr-ivory p-7">
              <h3 className="ed-h3">{w.title}</h3>
              <p className="eyebrow mt-2 text-[0.625rem] text-kr-secondary">{w.length}</p>
              <p className="mt-4 font-kr-label text-sm leading-relaxed font-light text-kr-charcoal/75">{w.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function PrinciplesSection() {
  return (
    <section aria-labelledby="principles-heading" className="bg-kr-sand/40 py-24 text-kr-charcoal">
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

export function PolicySection() {
  return (
    <section id="resort-policy" aria-labelledby="policy-heading" className="bg-kr-ivory py-24 text-kr-charcoal">
      <div className={wrap}>
        <p className={eyebrow}>{POLICY.eyebrow}</p>
        <h2 id="policy-heading" className="ed-h2 mt-4">{POLICY.title}</h2>
        <dl className="mt-10 grid gap-px bg-kr-sand sm:grid-cols-2 lg:grid-cols-4">
          {POLICY.facts.map((f) => (
            <div key={f.label} className="bg-kr-ivory p-6">
              <dt className="eyebrow text-[0.625rem] text-kr-secondary">{f.label}</dt>
              <dd className="ed-h3 mt-2">{f.value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-12 grid gap-10 md:grid-cols-2">
          {POLICY.rules.map((r) => (
            <div key={r.n}>
              <p className="eyebrow text-[0.625rem] text-kr-secondary">{r.n}</p>
              <h3 className="ed-h3 mt-2">{r.title}</h3>
              <p className="mt-3 font-kr-label text-sm leading-relaxed font-light text-kr-charcoal/75">{r.text}</p>
            </div>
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
  const link = "underline-offset-4 hover:underline";
  return (
    <>
      <section id="contact" aria-labelledby="contact-heading" className="bg-kr-sand/40 py-24 text-kr-charcoal">
        <div className={`${wrap} grid gap-12 lg:grid-cols-[5fr_7fr]`}>
          <div>
            <p className={eyebrow}>Destination & arrivals</p>
            <h2 id="contact-heading" className="ed-h2 mt-4">Kovalam, Kerala</h2>
            <p className="mt-6 max-w-xl font-kr-label text-[15px] leading-relaxed font-light text-kr-charcoal/80">
              Gomugham sits on the Kovalam coast, about 16 km from Thiruvananthapuram airport and a short walk from the lighthouse beach.
            </p>
            <div className="mt-8 space-y-3 font-kr-label text-sm text-kr-charcoal/80">
              {address ? <p className="whitespace-pre-line">{address}</p> : null}
              {phone ? <p>Phone: <a className={link} href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a></p> : null}
              {waDigits ? <p>WhatsApp: <a className={link} href={`https://wa.me/${waDigits}`} target="_blank" rel="noopener noreferrer">{whatsapp}</a></p> : null}
              {email ? <p>Email: <a className={link} href={`mailto:${email}`}>{email}</a></p> : null}
              {checkIn || checkOut ? <p>{checkIn ? `Check-in from ${checkIn}` : null}{checkIn && checkOut ? " · " : null}{checkOut ? `Check-out by ${checkOut}` : null}</p> : null}
              {mapsUrl ? <p><a className={`${link} font-medium`} href={mapsUrl} target="_blank" rel="noopener noreferrer">Open directions</a></p> : null}
            </div>
          </div>
          <div>
            <p className={eyebrow}>Write to us</p>
            <h3 className="ed-h3 mt-4 mb-6">Send an enquiry</h3>
            <EnquiryForm resortName={resortName} whatsapp={whatsapp} />
          </div>
        </div>
      </section>
      <section aria-labelledby="reserve-heading" className="bg-kr-forest py-24 text-kr-ivory">
        <div className={wrap}>
          <p className="eyebrow text-kr-ivory/70">Direct reservations</p>
          <h2 id="reserve-heading" className="ed-h2 mt-4 max-w-2xl">Begin Your Quiet Escape</h2>
          <p className="mt-4 max-w-xl font-kr-label text-[15px] leading-relaxed font-light text-kr-ivory/80">Choose your dates and we will show the rooms that are free, with the full price before you pay.</p>
          <div className="mt-10"><AvailabilityBar id="reserve" label="Check suite availability" onDark /></div>
          <p className="mt-6 font-kr-label text-sm text-kr-ivory/70">Questions first? <Link href="/book" className="underline underline-offset-4">Open the booking page</Link>.</p>
        </div>
      </section>
    </>
  );
}
