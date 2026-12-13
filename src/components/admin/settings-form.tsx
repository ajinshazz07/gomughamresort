"use client";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/auth/form-field";
import { FormMessage } from "@/components/auth/form-message";
import { useActionForm } from "@/components/auth/use-action-form";
import { SETTING_LABELS, settingsSchema, type SettingKey } from "@/lib/settings/settings";
import { updateSettingsAction } from "@/app/admin/(panel)/settings/actions";

const GROUPS: { title: string; keys: SettingKey[] }[] = [
  { title: "Resort", keys: ["resort_name", "tagline", "address"] },
  { title: "Contact", keys: ["phone", "whatsapp", "email"] },
  { title: "Stay times", keys: ["check_in_time", "check_out_time"] },
  { title: "Links", keys: ["google_maps_url", "instagram_url", "facebook_url"] },
];

const INPUT_TYPE: Partial<Record<SettingKey, string>> = {
  email: "email",
  phone: "tel",
  whatsapp: "tel",
  check_in_time: "time",
  check_out_time: "time",
  google_maps_url: "url",
  instagram_url: "url",
  facebook_url: "url",
};

export function SettingsForm({ values, canEdit }: { values: Record<SettingKey, string>; canEdit: boolean }) {
  const { form, onSubmit, pending, error, message } = useActionForm(settingsSchema, values, updateSettingsAction);
  const { errors } = form.formState;

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-3xl gap-6">
      {!canEdit ? <p className="rounded-lg bg-muted p-3 text-sm">Only an admin can change these settings.</p> : null}
      <fieldset disabled={!canEdit || pending} className="grid gap-6">
        {GROUPS.map((group) => (
          <div key={group.title} className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
            <h2 className="font-semibold sm:col-span-2">{group.title}</h2>
            {group.keys.map((key) => (
              <FormField
                key={key}
                id={`setting-${key}`}
                label={SETTING_LABELS[key]}
                type={INPUT_TYPE[key] ?? "text"}
                maxLength={500}
                {...form.register(key)}
                error={errors[key]?.message}
              />
            ))}
          </div>
        ))}
      </fieldset>
      <FormMessage error={error} message={message} />
      {canEdit ? (
        <Button type="submit" disabled={pending} className="justify-self-start">
          {pending ? "Saving…" : "Save settings"}
        </Button>
      ) : null}
    </form>
  );
}
