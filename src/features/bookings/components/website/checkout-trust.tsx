import { LockKeyIcon, ReceiptIcon, ShieldCheckIcon, WhatsappLogoIcon } from "@/shared/ui/icons";
import { getPublicSettings } from "@/features/cms/services/public-cms.service";

/** Quiet reassurance under the checkout. The WhatsApp line shows only when the resort has saved a number. */
export async function CheckoutTrust() {
  const whatsapp = (await getPublicSettings()).whatsapp.replace(/\D/g, "");
  const item = "flex items-center gap-2.5";
  const mark = "size-5 shrink-0 text-kr-primary";
  return (
    <ul aria-label="Why book here" className="grid gap-3 border-t pt-5 text-sm text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
      <li className={item}><LockKeyIcon weight="duotone" className={mark} aria-hidden="true" />Secure booking</li>
      <li className={item}><ReceiptIcon weight="duotone" className={mark} aria-hidden="true" />Price shown with GST</li>
      <li className={item}><ShieldCheckIcon weight="duotone" className={mark} aria-hidden="true" />Booked directly with the resort</li>
      {whatsapp ? (
        <li className={item}>
          <WhatsappLogoIcon weight="duotone" className={mark} aria-hidden="true" />
          <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
            Booking help on WhatsApp<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </li>
      ) : null}
    </ul>
  );
}
