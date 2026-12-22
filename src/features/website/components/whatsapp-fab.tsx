import { getPublicSettings } from "@/features/cms/services/public-cms.service";
import { SmartFloatingAction } from "@/features/website/components/SmartFloatingAction";

/** The floating action on every public page. The WhatsApp number and resort name come from the admin settings; without a number only the scroll-down hint shows. */
export async function WhatsappFab() {
  const s = await getPublicSettings();
  return <SmartFloatingAction whatsapp={s.whatsapp.replace(/\D/g, "")} resortName={s.resort_name || "Gomugham Retreat"} />;
}
