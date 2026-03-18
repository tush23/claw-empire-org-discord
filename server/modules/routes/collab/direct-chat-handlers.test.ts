import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createDirectChatHandlers } from "./direct-chat-handlers.ts";
import type { DirectChatDeps } from "./direct-chat-types.ts";
import { initializeProjectResolution, type DelegationOptions } from "./project-resolution.ts";

function setupDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE agents (
      id TEXT PRIMARY KEY,
      name TEXT,
      name_ko TEXT,
      role TEXT,
      personality TEXT,
      status TEXT,
      department_id TEXT,
      current_task_id TEXT,
      avatar_emoji TEXT,
      cli_provider TEXT,
      oauth_account_id TEXT,
      api_provider_id TEXT,
      api_model TEXT,
      cli_model TEXT,
      cli_reasoning_level TEXT,
      acts_as_planning_leader INTEGER
    );
    CREATE TABLE projects (
      id TEXT PRIMARY KEY,
      name TEXT,
      core_goal TEXT,
      project_path TEXT,
      default_pack_key TEXT NOT NULL DEFAULT 'development',
      last_used_at INTEGER,
      updated_at INTEGER
    );
    CREATE TABLE tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      department_id TEXT,
      assigned_agent_id TEXT,
      project_id TEXT,
      status TEXT NOT NULL,
      priority INTEGER NOT NULL,
      task_type TEXT NOT NULL,
      workflow_pack_key TEXT NOT NULL,
      project_path TEXT,
      hidden INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE messages (
      id TEXT PRIMARY KEY,
      sender_type TEXT,
      sender_id TEXT,
      receiver_type TEXT,
      receiver_id TEXT,
      content TEXT,
      message_type TEXT,
      task_id TEXT,
      created_at INTEGER
    );
    CREATE TABLE pending_agent_actions (
      agent_id TEXT PRIMARY KEY,
      state TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      requested_at INTEGER NOT NULL
    );
    CREATE TABLE messenger_active_project_context (
      context_key TEXT PRIMARY KEY,
      channel TEXT NOT NULL,
      target_id TEXT NOT NULL,
      session_key TEXT,
      project_id TEXT,
      project_path TEXT,
      project_context TEXT,
      updated_at INTEGER NOT NULL
    );
  `);

  db.prepare(
    `
      INSERT INTO agents (
        id, name, name_ko, role, personality, status, department_id, current_task_id,
        avatar_emoji, cli_provider, oauth_account_id, api_provider_id, api_model, cli_model,
        cli_reasoning_level, acts_as_planning_leader
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
  ).run(
    "ceo-agent",
    "ceo-agent",
    "ceo-agent",
    "team_leader",
    null,
    "idle",
    "planning",
    null,
    ":)",
    null,
    null,
    null,
    null,
    null,
    null,
    0,
  );

  db.prepare(
    "INSERT INTO projects (id, name, core_goal, project_path, default_pack_key, last_used_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run("project-1", "LawUnbox", "Fix the current blockers", "/tmp/lawunbox", "development", 1000, 1000);

  return db;
}

function createDeps(db: DatabaseSync, sentMessages: string[], overrides: Partial<DirectChatDeps> = {}) {
  const projectResolution = initializeProjectResolution({ db });
  const handleTaskDelegation = (overrides.handleTaskDelegation as any) ?? vi.fn();
  const runAgentOneShot = overrides.runAgentOneShot
    ? overrides.runAgentOneShot
    : async (_agent: unknown, prompt: string) => {
        if (prompt.includes("Classify the CEO message")) {
          return { text: "casual_chat" };
        }
        return { text: "Acknowledged." };
      };
  return {
    db: db as any,
    logsDir: "/tmp",
    nowMs: () => 1000,
    randomDelay: () => 0,
    broadcast: () => {},
    appendTaskLog: () => {},
    recordTaskCreationAudit: () => {},
    resolveLang: () => "en" as const,
    resolveProjectPath: (taskLike: { project_path?: string | null }) => taskLike.project_path ?? process.cwd(),
    detectProjectPath: () => null,
    normalizeTextField: projectResolution.normalizeTextField,
    resolveProjectFromOptions: projectResolution.resolveProjectFromOptions,
    buildRoundGoal: projectResolution.buildRoundGoal,
    getDeptName: () => "Planning",
    l: (ko: string[], en: string[], ja?: string[], zh?: string[]) => ({
      ko,
      en,
      ja: ja ?? en,
      zh: zh ?? en,
    }),
    pickL: (pool: Record<string, string[]>, lang: string) => pool[lang][0] ?? "",
    sendAgentMessage: (_agent: unknown, content: string) => {
      sentMessages.push(content);
    },
    sendMessengerReaction: vi.fn().mockResolvedValue(undefined),
    sendMessengerSessionReaction: vi.fn().mockResolvedValue(undefined),
    registerTaskMessengerRoute: () => {},
    chooseSafeReply: (run: { text?: string }) => run.text ?? "",
    buildCliFailureMessage: () => "offline",
    buildDirectReplyPrompt: () => ({ prompt: "direct-reply", lang: "en" as const }),
    getEnrichedContext: () => "",
    runAgentOneShot,
    executeApiProviderAgent: async () => {},
    executeCopilotAgent: async () => {},
    executeAntigravityAgent: async () => {},
    isTaskWorkflowInterrupted: () => false,
    startTaskExecutionForAgent: () => {},
    handleTaskDelegation,
    ...overrides,
  };
}

describe("createDirectChatHandlers", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("persists active project context when project binding arrives through options", async () => {
    vi.useFakeTimers();
    const db = setupDb();
    const sentMessages: string[] = [];
    try {
      const handlers = createDirectChatHandlers(createDeps(db, sentMessages));
      const options: DelegationOptions = {
        projectId: "project-1",
        messengerChannel: "discord",
        messengerTargetId: "channel:lawunbox",
        messengerSessionKey: "discord:session-1",
      };

      await handlers.scheduleAgentReply("ceo-agent", "hello there", "chat", options);
      await vi.runAllTimersAsync();

      const row = db.prepare(
        "SELECT project_id, project_path FROM messenger_active_project_context WHERE context_key = ?",
      ).get("discord:session-1") as { project_id: string; project_path: string } | undefined;

      expect(row?.project_id).toBe("project-1");
      expect(row?.project_path).toBe("/tmp/lawunbox");
    } finally {
      db.close();
    }
  });

  it("uses the resolved active project context for task-style follow-up messages", async () => {
    vi.useFakeTimers();
    const db = setupDb();
    const sentMessages: string[] = [];
    try {
      db.prepare(
        `
          INSERT INTO messenger_active_project_context
            (context_key, channel, target_id, session_key, project_id, project_path, project_context, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
      ).run(
        "discord:session-1",
        "discord",
        "channel:lawunbox",
        "discord:session-1",
        "project-1",
        "/tmp/lawunbox",
        "Fix the current blockers",
        1000,
      );

      const deps = createDeps(db, sentMessages);
      const handlers = createDirectChatHandlers(deps);
      const options: DelegationOptions = {
        messengerChannel: "discord",
        messengerTargetId: "channel:lawunbox",
        messengerSessionKey: "discord:session-1",
      };

      await handlers.scheduleAgentReply("ceo-agent", "implement the current project validation fix", "chat", options);
      await vi.runAllTimersAsync();

      expect(deps.handleTaskDelegation).toHaveBeenCalled();
      const [, , , delegationOptions] = (deps.handleTaskDelegation as any).mock.calls[0] || [];
      expect(delegationOptions.projectId).toBe("project-1");
      expect(sentMessages.some((message) => message.includes("Existing project"))).toBe(false);
      expect(sentMessages.some((message) => message.includes("new project"))).toBe(false);
    } finally {
      db.close();
    }
  });

  it("does not create a task for informational project report queries", async () => {
    vi.useFakeTimers();
    const db = setupDb();
    const sentMessages: string[] = [];
    try {
      const handlers = createDirectChatHandlers(createDeps(db, sentMessages));
      const options: DelegationOptions = {
        projectId: "project-1",
        messengerChannel: "discord",
        messengerTargetId: "channel:lawunbox",
        messengerSessionKey: "discord:session-1",
      };

      await handlers.scheduleAgentReply("ceo-agent", "project report?", "chat", options);
      await vi.runAllTimersAsync();

      const taskCount = db.prepare("SELECT COUNT(*) as c FROM tasks").get() as { c: number };
      const pendingCount = db.prepare("SELECT COUNT(*) as c FROM pending_agent_actions").get() as { c: number };
      expect(taskCount.c).toBe(0);
      expect(pendingCount.c).toBe(0);
      expect(sentMessages.some((msg) => msg.toLowerCase().includes("project"))).toBe(true);
    } finally {
      db.close();
    }
  });

  it("injects meeting skip policy into task delegation", async () => {
    vi.useFakeTimers();
    const db = setupDb();
    const sentMessages: string[] = [];
    try {
      const deps = createDeps(db, sentMessages);
      const handlers = createDirectChatHandlers(deps);
      const options: DelegationOptions = {
        projectId: "project-1",
        projectPath: "/tmp/lawunbox",
        messengerChannel: "discord",
        messengerTargetId: "channel:lawunbox",
        messengerSessionKey: "discord:session-1",
      };

      await handlers.scheduleAgentReply("ceo-agent", "implement the auth fix", "chat", options);
      await vi.runAllTimersAsync();

      expect((deps.handleTaskDelegation as any).mock.calls.length).toBeGreaterThan(0);
      const [, , , delegationOptions] = (deps.handleTaskDelegation as any).mock.calls[0] || [];
      expect(delegationOptions.skipPlannedMeeting).toBe(true);
    } finally {
      db.close();
    }
  });
});
