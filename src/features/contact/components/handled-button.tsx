"use client";

import { useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { setEnquiryHandledAction } from "@/app/admin/(panel)/enquiries/actions";

export function HandledButton({ id, handled }: { id: string; handled: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => start(async () => { await setEnquiryHandledAction(id, !handled); })}>
      {handled ? "Reopen" : "Mark handled"}
    </Button>
  );
}
