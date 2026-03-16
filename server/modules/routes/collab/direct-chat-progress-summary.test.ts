import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { buildProjectProgressSummary, buildProjectStatusReply } from "./direct-chat-progress-summary.ts";

function createDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      status TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      assigned_agent_id TEXT,
      project_id TEXT,
      project_path TEXT,
      hidden INTEGER DEFAULT 0
    );
    CREATE TABLE agents (
      id TEXT PRIMARY KEY,
      name TEXT,
      name_ko TEXT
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
    CREATE TABLE task_logs (
      task_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
  `);
  db.prepare("INSERT INTO agents (id, name, name_ko) VALUES (?, ?, ?)").run("agent-1", "planner", "플래너");
  db.prepare(
    "INSERT INTO tasks (id, title, status, updated_at, assigned_agent_id, project_id, project_path, hidden) VALUES (?, ?, ?, ?, ?, ?, ?, 0)",
  ).run("task-1", "Ship review summary", "review", 1000, "agent-1", "project-1", "/tmp/project",);
  db.prepare(
    "INSERT INTO tasks (id, title, status, updated_at, assigned_agent_id, project_id, project_path, hidden) VALUES (?, ?, ?, ?, ?, ?, ?, 0)",
  ).run("task-2", "Close design checklist", "done", 900, "agent-1", "project-1", "/tmp/project",);
  return db;
}

describe("buildProjectProgressSummary", () => {
  it("emits parser-friendly uppercase labels for project progress", () => {
    const db = createDb();
    try {
      const summary = buildProjectProgressSummary(
        {
          db,
          l: (ko, en, ja = en, zh = en) => ({ ko, en, ja, zh }),
          pickL: (pool, lang) => pool[lang][0] ?? "",
          resolveLang: () => "en",
          resolveProjectFromOptions: () => ({
            id: "project-1",
            name: "Testing Project",
            projectPath: "/tmp/project",
            coreGoal: "Ship dashboard polish",
          }),
          detectProjectPath: () => null,
          normalizeTextField: (value) => (typeof value === "string" ? value.trim() : null),
        },
        {
          id: "agent-1",
          name: "planner",
          name_ko: "플래너",
          role: "team_leader",
          personality: null,
          status: "idle",
          department_id: null,
          current_task_id: null,
          avatar_emoji: ":)",
          cli_provider: null,
          oauth_account_id: null,
          api_provider_id: null,
          api_model: null,
          cli_model: null,
          cli_reasoning_level: null,
        },
        "current project status?",
        { projectId: "project-1", projectPath: "/tmp/project" },
      );

      expect(summary.content).toContain("PROJECT: Testing Project");
      expect(summary.content).toContain("TOTAL: 2");
      expect(summary.content).toContain("COMPLETION: 50%");
      expect(summary.content).toContain("STATUS:");
      expect(summary.content).toContain("RECENT UPDATES:");
    } finally {
      db.close();
    }
  });

  it("uses stored active project context when current options do not include a project", () => {
    const db = createDb();
    try {
      db.prepare(
        `
          INSERT INTO messenger_active_project_context
            (context_key, channel, target_id, session_key, project_id, project_path, project_context, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
      ).run("discord:ops", "discord", "channel:room-1", "discord:ops", "project-1", "/tmp/project", "Ship dashboard polish", 1000);

      const summary = buildProjectProgressSummary(
        {
          db,
          l: (ko, en, ja = en, zh = en) => ({ ko, en, ja, zh }),
          pickL: (pool, lang) => pool[lang][0] ?? "",
          resolveLang: () => "en",
          resolveProjectFromOptions: (options) => ({
            id: options.projectId ?? null,
            name: options.projectId ? "Testing Project" : null,
            projectPath: options.projectPath ?? null,
            coreGoal: options.projectContext ?? null,
          }),
          detectProjectPath: () => null,
          normalizeTextField: (value) => (typeof value === "string" ? value.trim() : null),
        },
        {
          id: "agent-1",
          name: "planner",
          name_ko: "플래너",
          role: "team_leader",
          personality: null,
          status: "idle",
          department_id: null,
          current_task_id: null,
          avatar_emoji: ":)",
          cli_provider: null,
          oauth_account_id: null,
          api_provider_id: null,
          api_model: null,
          cli_model: null,
          cli_reasoning_level: null,
        },
        "current project status?",
        { messengerChannel: "discord", messengerTargetId: "channel:room-1", messengerSessionKey: "discord:ops" },
      );

      expect(summary.projectFound).toBe(true);
      expect(summary.content).toContain("PROJECT: Testing Project");
    } finally {
      db.close();
    }
  });

  it("resolves current-project lookup from normalized messenger route history", () => {
    const db = createDb();
    try {
      db.prepare(
        "INSERT INTO task_logs (task_id, kind, message, created_at) VALUES (?, ?, ?, ?)",
      ).run("task-1", "system", "[messenger-route] discord:room-1", 1000);

      const summary = buildProjectProgressSummary(
        {
          db,
          l: (ko, en, ja = en, zh = en) => ({ ko, en, ja, zh }),
          pickL: (pool, lang) => pool[lang][0] ?? "",
          resolveLang: () => "en",
          resolveProjectFromOptions: (options) => ({
            id: options.projectId ?? null,
            name: options.projectId ? "Testing Project" : null,
            projectPath: options.projectPath ?? null,
            coreGoal: options.projectContext ?? null,
          }),
          detectProjectPath: () => null,
          normalizeTextField: (value) => (typeof value === "string" ? value.trim() : null),
        },
        {
          id: "agent-1",
          name: "planner",
          name_ko: "플래너",
          role: "team_leader",
          personality: null,
          status: "idle",
          department_id: null,
          current_task_id: null,
          avatar_emoji: ":)",
          cli_provider: null,
          oauth_account_id: null,
          api_provider_id: null,
          api_model: null,
          cli_model: null,
          cli_reasoning_level: null,
        },
        "current project status?",
        { messengerChannel: "discord", messengerTargetId: "channel:room-1", projectId: "project-1", projectPath: "/tmp/project" },
      );

      expect(summary.projectFound).toBe(true);
      expect(summary.content).toContain("PROJECT: Testing Project");
    } finally {
      db.close();
    }
  });

  it("falls back to ask for project when only route history exists", () => {
    const db = createDb();
    try {
      db.prepare(
        "INSERT INTO task_logs (task_id, kind, message, created_at) VALUES (?, ?, ?, ?)",
      ).run("task-1", "system", "[messenger-route] discord:room-1", 1000);

      const summary = buildProjectStatusReply(
        {
          db,
          l: (ko, en, ja = en, zh = en) => ({ ko, en, ja, zh }),
          pickL: (pool, lang) => pool[lang][0] ?? "",
          resolveLang: () => "en",
          resolveProjectFromOptions: (options) => ({
            id: options.projectId ?? null,
            name: options.projectId ? "Testing Project" : null,
            projectPath: options.projectPath ?? null,
            coreGoal: options.projectContext ?? null,
          }),
          detectProjectPath: () => null,
          normalizeTextField: (value) => (typeof value === "string" ? value.trim() : null),
        },
        {
          id: "agent-1",
          name: "planner",
          name_ko: "플래너",
          role: "team_leader",
          personality: null,
          status: "idle",
          department_id: null,
          current_task_id: null,
          avatar_emoji: ":)",
          cli_provider: null,
          oauth_account_id: null,
          api_provider_id: null,
          api_model: null,
          cli_model: null,
          cli_reasoning_level: null,
        },
        "current project status?",
        { messengerChannel: "discord", messengerTargetId: "channel:room-1" },
        "progress_summary",
      );

      expect(summary.projectFound).toBe(false);
    } finally {
      db.close();
    }
  });

  it("builds task list summary without completion header", () => {
    const db = createDb();
    try {
      const summary = buildProjectStatusReply(
        {
          db,
          l: (ko, en, ja = en, zh = en) => ({ ko, en, ja, zh }),
          pickL: (pool, lang) => pool[lang][0] ?? "",
          resolveLang: () => "en",
          resolveProjectFromOptions: () => ({
            id: "project-1",
            name: "Testing Project",
            projectPath: "/tmp/project",
            coreGoal: "Ship dashboard polish",
          }),
          detectProjectPath: () => null,
          normalizeTextField: (value) => (typeof value === "string" ? value.trim() : null),
        },
        {
          id: "agent-1",
          name: "planner",
          name_ko: "플래너",
          role: "team_leader",
          personality: null,
          status: "idle",
          department_id: null,
          current_task_id: null,
          avatar_emoji: ":)",
          cli_provider: null,
          oauth_account_id: null,
          api_provider_id: null,
          api_model: null,
          cli_model: null,
          cli_reasoning_level: null,
        },
        "any task available?",
        { projectId: "project-1", projectPath: "/tmp/project" },
        "task_list",
      );

      expect(summary.projectFound).toBe(true);
      expect(summary.content).toContain("PROJECT: Testing Project");
      expect(summary.content).toContain("OPEN TASKS:");
      expect(summary.content).not.toContain("COMPLETION:");
    } finally {
      db.close();
    }
  });

  it("builds blocker summary listing pending tasks", () => {
    const db = createDb();
    try {
      db.prepare(
        "INSERT INTO tasks (id, title, status, updated_at, assigned_agent_id, project_id, project_path, hidden) VALUES (?, ?, ?, ?, ?, ?, ?, 0)",
      ).run("task-3", "Resolve validation issue", "pending", 1100, "agent-1", "project-1", "/tmp/project",);

      const summary = buildProjectStatusReply(
        {
          db,
          l: (ko, en, ja = en, zh = en) => ({ ko, en, ja, zh }),
          pickL: (pool, lang) => pool[lang][0] ?? "",
          resolveLang: () => "en",
          resolveProjectFromOptions: () => ({
            id: "project-1",
            name: "Testing Project",
            projectPath: "/tmp/project",
            coreGoal: "Ship dashboard polish",
          }),
          detectProjectPath: () => null,
          normalizeTextField: (value) => (typeof value === "string" ? value.trim() : null),
        },
        {
          id: "agent-1",
          name: "planner",
          name_ko: "플래너",
          role: "team_leader",
          personality: null,
          status: "idle",
          department_id: null,
          current_task_id: null,
          avatar_emoji: ":)",
          cli_provider: null,
          oauth_account_id: null,
          api_provider_id: null,
          api_model: null,
          cli_model: null,
          cli_reasoning_level: null,
        },
        "what blockers do we have?",
        { projectId: "project-1", projectPath: "/tmp/project" },
        "blocker_summary",
      );

      expect(summary.projectFound).toBe(true);
      expect(summary.content).toContain("PROJECT: Testing Project");
      expect(summary.content).toContain("BLOCKERS:");
      expect(summary.content).toContain("Resolve validation issue");
    } finally {
      db.close();
    }
  });
});
