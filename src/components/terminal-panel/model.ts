import type { Agent, Task } from "../../types";
import type { LangText } from "../../i18n";

export interface TerminalPanelProps {
  taskId: string;
  task: Task | undefined;
  agent: Agent | undefined;
  agents: Agent[];
  initialTab?: "terminal" | "minutes";
  isGlobal?: boolean;
  onClose: () => void;
}

export const STATUS_BADGES: Record<string, { label: LangText; color: string }> = {
  in_progress: {
    label: { ko: "진행중", en: "Running", ja: "実行中", zh: "运行中" },
    color: "bg-amber-500/20 text-amber-400 border-amber-500/40",
  },
  review: {
    label: { ko: "검토", en: "Review", ja: "レビュー", zh: "审核" },
    color: "bg-primary/10 text-primary border-purple-500/40",
  },
  done: {
    label: { ko: "완료", en: "Done", ja: "完了", zh: "完成" },
    color: "bg-primary/10 text-primary border-primary/30",
  },
  inbox: {
    label: { ko: "수신함", en: "Inbox", ja: "受信箱", zh: "收件箱" },
    color: "bg-muted text-muted-foreground border-border",
  },
  planned: {
    label: { ko: "예정", en: "Planned", ja: "予定", zh: "计划" },
    color: "bg-primary/10 text-primary border-primary/30",
  },
  cancelled: {
    label: { ko: "취소", en: "Cancelled", ja: "キャンセル", zh: "已取消" },
    color: "bg-destructive text-destructive border-destructive/30",
  },
};

export interface TaskLogEntry {
  id: number;
  kind: string;
  message: string;
  created_at: number;
}

export const TERMINAL_TAIL_LINES = 2000;
export const TERMINAL_TASK_LOG_LIMIT = 300;
export const INTERVENTION_PROMPT_MAX_LENGTH = 4000;
