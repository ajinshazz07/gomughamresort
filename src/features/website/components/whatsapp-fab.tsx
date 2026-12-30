import { getPublicSettings } from "@/features/cms/services/public-cms.service";
import { whatsAppUrl } from "@/features/contact/lib/whatsapp";
import { SmartFloatingAction } from "@/features/website/components/SmartFloatingAction";

/** The floating action on every public page. The WhatsApp number and resort name come from the admin settings; without a number only the scroll-down hint shows. */
export async function WhatsappFab() {
  const s = await getPublicSettings();
  const message = `Hello ${s.resort_name || "Gomugham Retreat"}, I would like to check room availability for my stay. Could you tell me which rooms are free and the rates?`;
  return <SmartFloatingAction whatsappHref={whatsAppUrl(s.whatsapp, message)} />;
}
