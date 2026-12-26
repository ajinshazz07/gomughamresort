"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BellSimpleIcon } from "@/shared/ui/icons";
import { loadNotificationsAction, markNotificationsSeenAction } from "@/app/admin/(panel)/notification-actions";
import type { AdminNotification, NotificationFeed } from "../services/notifications.service";
import type { ShellAlert } from "./admin-shell";

const POLL_MS = 20_000;
const POPUP_MS = 8000;

const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/**
 * The top bar's bell: what needs attention, and what guests did recently. It asks the server every 20 seconds while
 * the tab is visible, and pops up anything that arrived since the last look.
 */
export function NotificationBell({ alerts, initial }: { alerts: ShellAlert[]; initial: NotificationFeed | null }) {
  const [feed, setFeed] = useState<NotificationFeed>(initial ?? { items: [], unread: 0 });
  const [popup, setPopup] = useState<AdminNotification[]>([]);
  const latest = useRef(initial?.items[0]?.id ?? 0);
  const details = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      if (!document.hidden) {
        const next = await loadNotificationsAction().catch(() => null); // offline: try again next time (a lost session redirects to the login)
        if (stopped) return;
        if (next) {
          const arrived = next.items.filter((n) => n.id > latest.current);
          latest.current = next.items[0]?.id ?? latest.current;
          setFeed(next);
          if (arrived.length) setPopup(arrived.slice(0, 3));
        }
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    };
    timer = setTimeout(tick, POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!popup.length) return;
    const timer = setTimeout(() => setPopup([]), POPUP_MS);
    return () => clearTimeout(timer);
  }, [popup]);

  const attention = alerts.reduce((n, a) => n + a.count, 0);
  const badge = attention + feed.unread;
  const label = ["Alerts", attention ? `${attention} need attention` : "", feed.unread ? `${feed.unread} new` : ""].filter(Boolean).join(", ");
  const close = () => {
    if (details.current) details.current.open = false;
  };

  function onToggle() {
    if (!details.current?.open || !feed.unread || !feed.items.length) return;
    setFeed((f) => ({ ...f, unread: 0 }));
    void markNotificationsSeenAction(feed.items[0].id);
  }

  const heading = "px-2 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase";

  return (
    <>
      <details ref={details} onToggle={onToggle} className="relative">
        <summary aria-label={label} className="relative grid size-10 cursor-pointer list-none place-items-center rounded-xl border bg-card [&::-webkit-details-marker]:hidden">
          <BellSimpleIcon className="size-5" aria-hidden="true" />
          {badge ? <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[11px] font-semibold text-white">{badge}</span> : null}
        </summary>
        <div className="absolute right-0 mt-2 max-h-[70vh] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border bg-card p-2 text-sm shadow-xl">
          <p className={heading}>Needs attention</p>
          {alerts.length ? (
            alerts.map((a) => (
              <Link key={a.href} href={a.href} onClick={close} className="flex items-center justify-between rounded-lg px-2 py-2 hover:bg-muted">
                <span>{a.label}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${a.count ? "bg-rose-100 text-rose-700" : "bg-muted text-muted-foreground"}`}>{a.count}</span>
              </Link>
            ))
          ) : (
            <p className="px-2 py-2 text-muted-foreground">Nothing to review right now.</p>
          )}
          <p className={`${heading} mt-1 border-t pt-3`}>Recent activity</p>
          {feed.items.length ? (
            <ul aria-label="Recent activity">
              {feed.items.map((n) => (
                <li key={n.id}>
                  <Link href={n.link} onClick={close} className="grid rounded-lg px-2 py-2 hover:bg-muted">
                    <span>{n.title}</span>
                    <span className="text-xs text-muted-foreground">{when.format(new Date(n.createdAt))}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-2 py-2 text-muted-foreground">No activity yet.</p>
          )}
        </div>
      </details>

      <div role="status" className="fixed right-4 bottom-4 z-50 grid w-80 max-w-[calc(100vw-2rem)] gap-2">
        {popup.map((n) => (
          <Link key={n.id} href={n.link} onClick={() => setPopup([])} className="rounded-xl border bg-card p-3 text-sm font-medium shadow-xl hover:bg-muted">
            {n.title}
          </Link>
        ))}
      </div>
    </>
  );
}
