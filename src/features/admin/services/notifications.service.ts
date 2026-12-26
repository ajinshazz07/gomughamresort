import "server-only";
import { createClient } from "@/server/supabase/server";
import { requireAdminPanel } from "@/features/auth/services/session";

export type AdminNotification = { id: number; title: string; link: string; createdAt: string };
export type NotificationFeed = { items: AdminNotification[]; unread: number };

const SHOWN = 20;

/**
 * The newest notices this person may see (the database filters by permission) and how many are new to them.
 * Null when they can't be read: the bell keeps what it had, and the panel itself still works.
 */
export async function getNotifications(): Promise<NotificationFeed | null> {
  const user = await requireAdminPanel();
  const db = await createClient();
  const { data: read, error: readError } = await db.from("admin_notification_reads").select("seen_id").eq("user_id", user.id).maybeSingle();
  const [list, unread] = await Promise.all([
    db.from("admin_notifications").select("id, title, link, created_at").order("id", { ascending: false }).limit(SHOWN),
    db.from("admin_notifications").select("id", { count: "exact", head: true }).gt("id", read?.seen_id ?? 0),
  ]);
  const error = readError ?? list.error ?? unread.error;
  if (error) {
    console.error(`admin notifications lookup failed: ${error.message}`);
    return null;
  }
  return {
    items: (list.data ?? []).map((n) => ({ id: n.id, title: n.title, link: n.link, createdAt: n.created_at })),
    unread: unread.count ?? 0,
  };
}

/** Remembers the newest notice this person has seen. */
export async function markNotificationsSeen(id: number): Promise<void> {
  const user = await requireAdminPanel();
  if (!Number.isSafeInteger(id) || id <= 0) return;
  const db = await createClient();
  const { error } = await db.from("admin_notification_reads").upsert({ user_id: user.id, seen_id: id });
  if (error) console.error(`admin notifications mark failed: ${error.message}`);
}
