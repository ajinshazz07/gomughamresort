import type { PageStatus } from "@/features/cms/services/pages.service";

export function StatusBadge({ status, hasUnpublishedChanges }: { status: PageStatus; hasUnpublishedChanges: boolean }) {
  if (status === "draft") return <span className="rounded-full bg-muted px-2 py-0.5 text-xs">Draft</span>;
  return (
    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100">
      {hasUnpublishedChanges ? "Published · unpublished changes" : "Published"}
    </span>
  );
}
