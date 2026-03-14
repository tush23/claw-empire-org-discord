import type { RuntimeContext } from "../../../types/runtime-context.ts";
import { createNotificationService } from "../../services/notifications.ts";

export function registerNotificationRoutes(ctx: Pick<RuntimeContext, "app" | "db" | "broadcast">): void {
  const { app, db, broadcast } = ctx;
  const svc = createNotificationService(db, broadcast);

  // GET /api/notifications — list recent notifications
  app.get("/api/notifications", (req, res) => {
    const unreadOnly = req.query.unread === "1";
    const limit = Math.min(parseInt(String(req.query.limit ?? "50"), 10) || 50, 200);
    const notifications = svc.getNotifications(limit, unreadOnly);
    const unread_count = svc.getUnreadCount();
    res.json({ notifications, unread_count });
  });

  // PATCH /api/notifications/:id/read — mark one as read
  app.patch("/api/notifications/:id/read", (req, res) => {
    const id = String(req.params.id);
    const existing = db.prepare("SELECT id FROM notifications WHERE id = ?").get(id);
    if (!existing) return res.status(404).json({ error: "not_found" });
    svc.markRead(id);
    res.json({ ok: true });
  });

  // POST /api/notifications/read-all — mark all as read
  app.post("/api/notifications/read-all", (_req, res) => {
    svc.markAllRead();
    res.json({ ok: true });
  });

  // DELETE /api/notifications/:id — delete one
  app.delete("/api/notifications/:id", (req, res) => {
    const id = String(req.params.id);
    svc.deleteNotification(id);
    res.json({ ok: true });
  });

  // DELETE /api/notifications — clear all
  app.delete("/api/notifications", (_req, res) => {
    svc.clearAll();
    res.json({ ok: true });
  });
}
