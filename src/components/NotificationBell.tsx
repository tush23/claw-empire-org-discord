import { useEffect, useRef, useState } from "react";
import { request } from "../api/core";

interface Notification {
  id: string;
  type: "task_failed" | "review_pending" | "agent_offline" | "decision_required" | "task_overdue" | "budget_warning" | "info";
  title: string;
  body: string | null;
  task_id: string | null;
  agent_id: string | null;
  read: number;
  created_at: number;
}

const TYPE_ICON: Record<Notification["type"], string> = {
  task_failed: "❌",
  review_pending: "📋",
  agent_offline: "😴",
  decision_required: "🧭",
  task_overdue: "⏰",
  budget_warning: "💰",
  info: "ℹ️",
};

function formatRelativeTime(ms: number): string {
  const diff = Date.now() - ms;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

interface NotificationBellProps {
  unreadCount: number;
  onCountChange: (count: number) => void;
}

export default function NotificationBell({ unreadCount, onCountChange }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const data = await request<{ notifications: Notification[] }>("/api/notifications?limit=30");
      setItems(data.notifications ?? []);
      const unread = (data.notifications ?? []).filter((n) => !n.read).length;
      onCountChange(unread);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      void fetchNotifications();
    }
  }, [open]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const handleMarkAllRead = async () => {
    try {
      await request("/api/notifications/read-all", { method: "POST" });
      setItems((prev) => prev.map((n) => ({ ...n, read: 1 })));
      onCountChange(0);
    } catch {
      // ignore
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      await request(`/api/notifications/${id}/read`, { method: "PATCH" });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: 1 } : n)));
      onCountChange(Math.max(0, unreadCount - 1));
    } catch {
      // ignore
    }
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors mobile-hidden"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
      >
        🔔
        {unreadCount > 0 && (
          <span
            className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-none text-destructive-foreground shadow-sm"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 top-full z-50 mt-2 w-80 rounded-xl bg-card border border-border shadow-2xl overflow-hidden"
        >
          <div
            className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30"
          >
            <span className="text-xs font-bold text-foreground">
              Notifications
            </span>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="text-[10px] font-medium text-primary hover:underline transition-all"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto">
            {loading && (
              <div className="py-8 text-center text-xs text-muted-foreground">
                <span className="inline-block animate-spin mr-2">⏳</span> Loading…
              </div>
            )}
            {!loading && items.length === 0 && (
              <div className="py-10 text-center text-xs text-muted-foreground flex flex-col items-center gap-2">
                <span className="text-2xl opacity-20">📭</span>
                No notifications
              </div>
            )}
            {!loading &&
              items.map((n) => (
                <div
                  key={n.id}
                  className={`flex gap-3 px-4 py-3 transition hover:bg-muted/50 border-b border-border last:border-0 ${n.read ? "opacity-70" : "bg-primary/[0.02]"}`}
                  onClick={() => {
                    if (!n.read) void handleMarkRead(n.id);
                  }}
                >
                  <span className="mt-0.5 flex-shrink-0 text-lg leading-none">{TYPE_ICON[n.type]}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className={`truncate text-xs font-semibold leading-snug ${n.read ? "text-muted-foreground" : "text-foreground"}`}>
                        {n.title}
                      </span>
                      {!n.read && (
                        <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary animate-pulse" />
                      )}
                    </div>
                    {n.body && (
                      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                        {n.body}
                      </p>
                    )}
                    <span className="mt-1.5 block text-[10px] font-medium text-muted-foreground/60 uppercase tracking-tighter">
                      {formatRelativeTime(n.created_at)}
                    </span>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
