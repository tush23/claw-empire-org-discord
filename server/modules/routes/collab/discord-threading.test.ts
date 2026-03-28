import { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { createDirectChatHandlers } from "./direct-chat-handlers.ts";
import type { DirectChatDeps } from "./direct-chat-types.ts";
import { initializeProjectResolution } from "./project-resolution.ts";
import { createDirectReplyRuntime } from "./direct-chat-runtime-reply.ts";

vi.mock("./direct-chat-runtime-reply.ts", () => ({
  createDirectReplyRuntime: vi.fn(),
}));

describe("Discord Threading Logic", () => {
  let db: DatabaseSync;
  let deps: DirectChatDeps;

  beforeEach(() => {
    vi.useFakeTimers();
    db = new DatabaseSync(":memory:");
    db.exec(`
      CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
      CREATE TABLE agents (
        id TEXT PRIMARY KEY,
        name TEXT,
        status TEXT,
        department_id TEXT,
        role TEXT,
        personality TEXT,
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
        updated_at INTEGER,
        created_at INTEGER
      );
      CREATE TABLE tasks (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT,
        department_id TEXT,
        assigned_agent_id TEXT,
        project_id TEXT,
        status TEXT NOT NULL DEFAULT 'inbox',
        priority INTEGER DEFAULT 0,
        task_type TEXT DEFAULT 'general',
        workflow_pack_key TEXT NOT NULL DEFAULT 'development',
        workflow_meta_json TEXT,
        output_format TEXT,
        project_path TEXT,
        result TEXT,
        started_at INTEGER,
        completed_at INTEGER,
        created_at INTEGER DEFAULT (unixepoch()*1000),
        updated_at INTEGER DEFAULT (unixepoch()*1000),
        source_task_id TEXT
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
      CREATE TABLE discord_reply_threads (
        thread_key TEXT PRIMARY KEY,
        channel_id TEXT NOT NULL,
        root_message_id TEXT,
        thread_id TEXT NOT NULL,
        updated_at INTEGER
      );
    `);

    db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run("messengerChannels", JSON.stringify({
      discord: { token: "encrypted-token", receiveEnabled: true }
    }));

    db.prepare("INSERT INTO projects (id, name, core_goal, project_path, default_pack_key, last_used_at, updated_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
      "proj-1", "Test Project", "Core Goal", "/tmp", "development", Date.now(), Date.now(), Date.now()
    );

    db.prepare(
      `
        INSERT INTO agents (
          id, name, status, department_id, role, personality, current_task_id,
          avatar_emoji, cli_provider, oauth_account_id, api_provider_id, api_model,
          cli_model, cli_reasoning_level, acts_as_planning_leader
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
    ).run(
      "agent-1",
      "Agent 1",
      "idle",
      "support",
      "support_lead",
      null,
      null,
      ":)",
      null,
      null,
      null,
      null,
      null,
      null,
      0
    );

    const pr = initializeProjectResolution({ db: db as any });

    const mockedRelay = vi.fn().mockResolvedValue(undefined);
    const mockedRun = vi.fn().mockImplementation((agent, message, messageType, options) => {
      mockedRelay(options, agent, "Mocked Response", { messageType });
    });
    const mockedSendAuto = vi.fn().mockImplementation((params) => {
      mockedRelay(params.options, params.agent, params.fallback, { messageType: params.messageType });
    });
    vi.mocked(createDirectReplyRuntime).mockReturnValue({
      relayReplyToMessenger: mockedRelay,
      startMessengerTypingHeartbeat: vi.fn().mockReturnValue(() => {}),
      composeInCharacterAutoMessage: vi.fn(),
      sendInCharacterAutoMessage: mockedSendAuto,
      runDirectReplyExecution: mockedRun,
    } as any);

    deps = {
      db: db as any,
      logsDir: "/tmp",
      nowMs: () => Date.now(),
      broadcast: vi.fn(),
      replyRuntime: {
        relayReplyToMessenger: mockedRelay,
        sendAgentMessage: vi.fn(),
        broadcast: vi.fn(),
      },
      taskExecution: {
        executeDirectTaskDelegation: vi.fn(),
      },
      taskPlanning: {
        startPlannedApprovalMeeting: vi.fn(),
      },
      detectProjectPath: vi.fn().mockReturnValue(null),
      resolveLang: () => "en" as const,
      resolveProjectPath: () => "/tmp",
      normalizeTextField: pr.normalizeTextField,
      resolveProjectFromOptions: pr.resolveProjectFromOptions,
      buildRoundGoal: pr.buildRoundGoal,
      getDeptName: () => "Planning",
      l: (ko: string[], en: string[]) => ({ ko, en, ja: en, zh: en }),
      pickL: (pool: Record<string, string[]>, lang: string) => pool[lang][0] ?? "",
      sendAgentMessage: vi.fn(),
      runAgentOneShot: vi.fn().mockResolvedValue({ text: "casual_chat" }),
      randomDelay: () => 0,
      appendTaskLog: vi.fn(),
      recordTaskCreationAudit: vi.fn(),
      registerTaskMessengerRoute: vi.fn(),
      buildDirectReplyPrompt: vi.fn().mockReturnValue({ prompt: "mock prompt", lang: "en" }),
      chooseSafeReply: vi.fn().mockReturnValue("mock reply"),
    } as any;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("should trigger thread creation for support keywords on Discord", async () => {
    const { scheduleAgentReply } = createDirectChatHandlers(deps);
    
    // Mock summarization logic
    vi.mocked(deps.runAgentOneShot).mockImplementation(async (_agent, prompt) => {
      if (prompt.includes("Summarize the user's initial query")) {
        return { text: "Account Access Help" };
      }
      if (prompt.includes("Classify the CEO message")) {
        return { text: "task_delegation" };
      }
      return { text: "casual_chat" };
    });

    await scheduleAgentReply("agent-1", "help me with my account", "chat", {
      messengerChannel: "discord",
      messengerTargetId: "channel-123",
      messengerMessageId: "msg-456",
    });

    // Check if relayReplyToMessenger was called with meta.task_title (for thread name)
    // and meta.discord_thread_key (to check for existing thread or create one)
    expect((deps as any).replyRuntime.relayReplyToMessenger).toHaveBeenCalledWith(
      expect.objectContaining({
        task_title: "Support: Account Access Help",
        discord_thread_key: "discord:channel-123:msg-456",
        messengerMessageId: "msg-456",
      }),
      expect.anything(),
      expect.anything(),
      expect.anything()
    );
  });
});
