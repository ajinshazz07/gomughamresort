import { getPublicSettings } from "@/features/cms/services/public-cms.service";

function telHref(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export async function SiteFooter() {
  const s = await getPublicSettings();
  const social = [
    { label: "Instagram", href: s.instagram_url },
    { label: "Facebook", href: s.facebook_url },
    { label: "Google Maps", href: s.google_maps_url },
  ].filter((l) => l.href);
  const whatsappDigits = s.whatsapp.replace(/\D/g, "");

  return (
    <footer className="mt-auto border-t bg-muted/40" aria-label="Contact and resort details">
      <div className="mx-auto grid max-w-6xl gap-8 px-6 py-10 text-sm sm:grid-cols-3">
        <div className="space-y-1">
          <p className="font-semibold">{s.resort_name || "Kovalam Resort"}</p>
          {s.address ? <p className="whitespace-pre-line text-muted-foreground">{s.address}</p> : null}
        </div>
        <div className="space-y-1">
          {s.phone ? (
            <p>
              Phone: <a href={telHref(s.phone)} className="underline-offset-4 hover:underline">{s.phone}</a>
            </p>
          ) : null}
          {whatsappDigits ? (
            <p>
              WhatsApp:{" "}
              <a href={`https://wa.me/${whatsappDigits}`} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">
                {s.whatsapp}
              </a>
            </p>
          ) : null}
          {s.email ? (
            <p>
              Email: <a href={`mailto:${s.email}`} className="underline-offset-4 hover:underline">{s.email}</a>
            </p>
          ) : null}
        </div>
        <div className="space-y-1">
          {s.check_in_time ? <p>Check-in: {s.check_in_time}</p> : null}
          {s.check_out_time ? <p>Check-out: {s.check_out_time}</p> : null}
          {social.length ? (
            <p className="flex flex-wrap gap-3 pt-1">
              {social.map((l) => (
                <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">
                  {l.label}
                </a>
              ))}
            </p>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
