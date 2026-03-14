import { randomUUID } from "node:crypto";

export type NotificationType =
  | "task_failed"
  | "review_pending"
  | "agent_offline"
  | "decision_required"
  | "task_overdue"
  | "budget_warning"
  | "info";

export interface CreateNotificationPayload {
  type: NotificationType;
  title: string;
  body?: string;
  task_id?: string;
  agent_id?: string;
}

export function createNotificationService(db: any, broadcast: (type: string, data: unknown) => void) {
  function createNotification(payload: CreateNotificationPayload): string {
    const id = randomUUID();
    db.prepare(
      `INSERT INTO notifications (id, type, title, body, task_id, agent_id, read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, unixepoch()*1000)`,
    ).run(
      id,
      payload.type,
      payload.title,
      payload.body ?? null,
      payload.task_id ?? null,
      payload.agent_id ?? null,
    );
    const row = db.prepare("SELECT * FROM notifications WHERE id = ?").get(id);
    broadcast("notification", row);
    return id;
  }

  function getNotifications(limit = 50, unreadOnly = false): unknown[] {
    const where = unreadOnly ? "WHERE read = 0" : "";
    return db
      .prepare(`SELECT * FROM notifications ${where} ORDER BY created_at DESC LIMIT ?`)
      .all(limit) as unknown[];
  }

  function getUnreadCount(): number {
    const row = db
      .prepare("SELECT COUNT(*) AS cnt FROM notifications WHERE read = 0")
      .get() as { cnt: number } | undefined;
    return row?.cnt ?? 0;
  }

  function markRead(id: string): void {
    db.prepare("UPDATE notifications SET read = 1 WHERE id = ?").run(id);
  }

  function markAllRead(): void {
    db.prepare("UPDATE notifications SET read = 1 WHERE read = 0").run();
  }

  function deleteNotification(id: string): void {
    db.prepare("DELETE FROM notifications WHERE id = ?").run(id);
  }

  function clearAll(): void {
    db.prepare("DELETE FROM notifications").run();
  }

  return { createNotification, getNotifications, getUnreadCount, markRead, markAllRead, deleteNotification, clearAll };
}
