import type { ReactNode } from "react";
import { CmsTabs } from "@/features/cms/components/admin/cms-tabs";

export default function CmsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid gap-6">
      <div className="grid gap-3">
        <h1 className="text-2xl font-semibold">Website content</h1>
        <CmsTabs />
      </div>
      {children}
    </div>
  );
}
