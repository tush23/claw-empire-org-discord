import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRunCompleteHandler } from "./run-complete-handler.ts";

function createDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT NOT NULL,
      task_type TEXT,
      workflow_pack_key TEXT,
      project_id TEXT,
      project_path TEXT,
      source_task_id TEXT,
      assigned_agent_id TEXT,
      department_id TEXT,
      result TEXT,
      updated_at INTEGER DEFAULT 0
    );

    CREATE TABLE subtasks (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      title TEXT,
      status TEXT NOT NULL,
      target_department_id TEXT,
      delegated_task_id TEXT,
      cli_tool_use_id TEXT,
      completed_at INTEGER,
      blocked_reason TEXT
    );

    CREATE TABLE agents (
      id TEXT PRIMARY KEY,
      name TEXT,
      name_ko TEXT,
      status TEXT,
      current_task_id TEXT,
      department_id TEXT,
      stats_tasks_done INTEGER DEFAULT 0,
      stats_xp INTEGER DEFAULT 0
    );

    CREATE TABLE agent_memories (
      id TEXT PRIMARY KEY,
      agent_id TEXT,
      memory_type TEXT,
      content TEXT,
      context_json TEXT,
      relevance_score REAL DEFAULT 1.0,
      created_at INTEGER DEFAULT 0,
      last_accessed_at INTEGER,
      access_count INTEGER DEFAULT 0
    );
  `);
  return db;
}

function createDeps(db: DatabaseSync, logsDir: string) {
  return {
    activeProcesses: new Map<string, unknown>(),
    stopProgressTimer: vi.fn(),
    db,
    stopRequestedTasks: new Set<string>(),
    stopRequestModeByTask: new Map<string, "pause" | "cancel">(),
    appendTaskLog: vi.fn(),
    clearTaskWorkflowState: vi.fn(),
    codexThreadToSubtask: new Map<string, string>(),
    nowMs: () => 1700000000000,
    logsDir,
    broadcast: vi.fn(),
    processSubtaskDelegations: vi.fn(),
    taskWorktrees: new Map<string, { worktreePath?: string; projectPath?: string; branchName?: string }>(),
    cleanupWorktree: vi.fn(),
    findTeamLeader: vi.fn(() => ({ id: "leader-1", name: "ceo-agent", name_ko: "ceo-agent", department_id: "planning" })),
    getAgentDisplayName: vi.fn(() => "ceo-agent"),
    pickL: (pool: any) => {
      if (Array.isArray(pool?.en)) return pool.en[0];
      if (Array.isArray(pool?.ko)) return pool.ko[0];
      return "";
    },
    l: (ko: string[], en: string[], ja?: string[], zh?: string[]) => ({ ko, en, ja: ja ?? en, zh: zh ?? en }),
    notifyCeo: vi.fn(),
    sendAgentMessage: vi.fn(),
    resolveLang: vi.fn(() => "en"),
    formatTaskSubtaskProgressSummary: vi.fn(() => "Overall: 2/9 done"),
    crossDeptNextCallbacks: new Map<string, () => void>(),
    recoverCrossDeptQueueAfterMissingCallback: vi.fn(),
    subtaskDelegationCallbacks: new Map<string, () => void>(),
    finishReview: vi.fn(),
    reconcileDelegatedSubtasksAfterRun: vi.fn(),
    completeTaskWithoutReview: vi.fn(),
    isReportDesignCheckpointTask: vi.fn(() => false),
    extractReportDesignParentTaskId: vi.fn(() => null),
    resumeReportAfterDesignCheckpoint: vi.fn(),
    isPresentationReportTask: vi.fn(() => false),
    readReportFlowValue: vi.fn(() => null),
    startReportDesignCheckpoint: vi.fn(() => false),
    upsertReportFlowValue: vi.fn((desc: string | null) => desc ?? ""),
    isReportRequestTask: vi.fn(() => false),
    notifyTaskStatus: vi.fn(),
    prettyStreamJson: vi.fn((raw: string) => raw),
    getWorktreeDiffSummary: vi.fn(() => "A  src/report.ts\nM  src/view.ts"),
    hasVisibleDiffSummary: vi.fn(() => true),
  } as any;
}

describe("run complete handler report formatting", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps structured completion content instead of tail-clipping the report", () => {
    vi.useFakeTimers();
    const db = createDb();
    const logsDir = fs.mkdtempSync(path.join(os.tmpdir(), "claw-report-format-"));
    try {
      const taskId = "task-report";
      db.prepare(
        `
          INSERT INTO tasks (
            id, title, description, status, workflow_pack_key, source_task_id, assigned_agent_id, department_id, project_id, project_path, updated_at
          )
          VALUES (?, ?, ?, 'in_progress', NULL, NULL, ?, 'planning', 'project-1', ?, 1)
        `,
      ).run(taskId, "progress report @CEO Agent", "report task", "agent-1", "/tmp/project");
      fs.writeFileSync(path.join(logsDir, `${taskId}.log`), `BEGIN\n${"detailed result line\n".repeat(120)}END\n`, "utf8");

      const deps = createDeps(db, logsDir);
      deps.activeProcesses.set(taskId, { pid: 101 });
      const { handleTaskRunComplete } = createRunCompleteHandler(deps);

      handleTaskRunComplete(taskId, 0);
      vi.runAllTimers();

      expect(deps.sendAgentMessage).toHaveBeenCalled();
      const reportContent = String(deps.sendAgentMessage.mock.calls[0]?.[1] ?? "");
      expect(reportContent).toContain("STATUS: Report Update");
      expect(reportContent).toContain("TASK: progress report @CEO Agent");
      expect(reportContent).toContain("RESULT:");
      expect(reportContent).toContain("BEGIN");
      expect(reportContent).toContain("END");
      expect(reportContent).toContain("RECENT UPDATES:");
      expect(reportContent).toContain("CHANGES");
      expect(reportContent).not.toContain("📋 Result: ...");
    } finally {
      db.close();
      fs.rmSync(logsDir, { recursive: true, force: true });
    }
  });
});
