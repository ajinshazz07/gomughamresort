"use server";

import { getNotifications, markNotificationsSeen, type NotificationFeed } from "@/features/admin/services/notifications.service";

export async function loadNotificationsAction(): Promise<NotificationFeed | null> {
  return getNotifications();
}

export async function markNotificationsSeenAction(id: number): Promise<void> {
  await markNotificationsSeen(id);
}
