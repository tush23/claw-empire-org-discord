import { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { initializeProjectResolution } from "./project-resolution.ts";
import { createDirectReplyRuntime } from "./direct-chat-runtime-reply.ts";
import { createPromptEnrichmentService } from "../../workflow/core/prompt-enrichment-tools.ts";
import { createConversationContextTools } from "../../workflow/core/conversation-context-tools.ts";

vi.mock("./direct-chat-runtime-reply.ts", () => ({
  createDirectReplyRuntime: vi.fn(),
}));

describe("Discord Thread History Filtering", () => {
  let db: DatabaseSync;
  let deps: any;

  beforeEach(() => {
    db = new DatabaseSync(":memory:");
    db.exec(`
      CREATE TABLE agents (id TEXT PRIMARY KEY, name TEXT, department_id TEXT, role TEXT, avatar_emoji TEXT, status TEXT);
      CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT);
      CREATE TABLE tasks (id TEXT PRIMARY KEY);
      CREATE TABLE pending_agent_actions (agent_id TEXT PRIMARY KEY, state TEXT, payload_json TEXT, requested_at INTEGER);
      CREATE TABLE messenger_active_project_context (context_key TEXT PRIMARY KEY, channel TEXT, target_id TEXT, updated_at INTEGER);
      CREATE TABLE messages (
        id TEXT PRIMARY KEY,
        sender_type TEXT NOT NULL,
        sender_id TEXT,
        receiver_type TEXT NOT NULL,
        receiver_id TEXT,
        content TEXT NOT NULL,
        message_type TEXT,
        task_id TEXT,
        messenger_channel TEXT,
        messenger_target_id TEXT,
        idempotency_key TEXT,
        created_at INTEGER
      );
      CREATE TABLE agent_learning_patterns (
        id TEXT PRIMARY KEY,
        agent_id TEXT NOT NULL,
        description TEXT NOT NULL,
        pattern_type TEXT NOT NULL,
        frequency INTEGER DEFAULT 1,
        last_observed_at INTEGER
      );
      CREATE TABLE agent_skills (
        id TEXT PRIMARY KEY,
        agent_id TEXT NOT NULL,
        skill_repo TEXT NOT NULL
      );
      CREATE TABLE agent_memories (
        id TEXT PRIMARY KEY,
        agent_id TEXT NOT NULL,
        content TEXT NOT NULL,
        memory_type TEXT NOT NULL,
        relevance_score REAL DEFAULT 1.0,
        created_at INTEGER
      );
    `);

    db.prepare("INSERT INTO agents (id, name, department_id, role, avatar_emoji, status) VALUES (?, ?, ?, ?, ?, ?)").run(
      "agent-1",
      "Agent 1",
      "support",
      "support_lead",
      "🤖",
      "idle"
    );

    const pr = initializeProjectResolution({ db: db as any });
    
    const convTools = createConversationContextTools({
      db: db as any,
      normalizeStreamChunk: (s) => String(s),
      summarizeForMeetingBubble: (s) => s,
    });

    const enrichmentService = createPromptEnrichmentService({
      db: db as any,
      getRecentConversationContext: convTools.getRecentConversationContext,
      persistenceService: {
        getLatestProjectSummary: () => null,
        getEntityLedger: () => [],
      },
    });

    const mockedRelay = vi.fn().mockResolvedValue(undefined);
    vi.mocked(createDirectReplyRuntime).mockReturnValue({
      relayReplyToMessenger: mockedRelay,
      startMessengerTypingHeartbeat: vi.fn().mockReturnValue(() => {}),
      composeInCharacterAutoMessage: vi.fn(),
      sendInCharacterAutoMessage: vi.fn(),
      runDirectReplyExecution: vi.fn(),
    } as any);

    deps = {
      db: db as any,
      logsDir: "/tmp",
      nowMs: () => Date.now(),
      replyRuntime: {
        relayReplyToMessenger: mockedRelay,
        sendAgentMessage: vi.fn(),
        broadcast: vi.fn(),
      },
      taskExecution: { executeDirectTaskDelegation: vi.fn() },
      taskPlanning: { startPlannedApprovalMeeting: vi.fn() },
      detectProjectPath: vi.fn().mockReturnValue(null),
      resolveLang: () => "en",
      resolveProjectPath: () => "/tmp",
      normalizeTextField: pr.normalizeTextField,
      resolveProjectFromOptions: pr.resolveProjectFromOptions,
      buildRoundGoal: pr.buildRoundGoal,
      getDeptName: () => "Support",
      getRoleLabel: (r: string) => r,
      l: (ko: string[], en: string[]) => ({ ko, en, ja: en, zh: en }),
      pickL: (pool: any, lang: string) => pool[lang][0] ?? "",
      sendAgentMessage: vi.fn(),
      runAgentOneShot: vi.fn().mockResolvedValue({ text: "casual_chat" }),
      randomDelay: () => 0,
      appendTaskLog: vi.fn(),
      recordTaskCreationAudit: vi.fn(),
      getEnrichedContext: enrichmentService.getEnrichedContext,
    };
  });

  it("should only include messages from the specific thread in context", async () => {
    // Insert messages from Thread A
    db.prepare(`
      INSERT INTO messages (id, sender_type, sender_id, receiver_type, receiver_id, content, messenger_channel, messenger_target_id, created_at)
      VALUES (?, 'ceo', NULL, 'agent', 'agent-1', ?, 'discord', 'thread:A', ?)
    `).run("m1", "Message in thread A", 1000);

    // Insert messages from Thread B
    db.prepare(`
      INSERT INTO messages (id, sender_type, sender_id, receiver_type, receiver_id, content, messenger_channel, messenger_target_id, created_at)
      VALUES (?, 'ceo', NULL, 'agent', 'agent-1', ?, 'discord', 'thread:B', ?)
    `).run("m2", "Message in thread B", 2000);

    const contextA = deps.getEnrichedContext({
      agentId: "agent-1",
      messengerChannel: "discord",
      messengerTargetId: "thread:A",
    });

    expect(contextA).toContain("Message in thread A");
    expect(contextA).not.toContain("Message in thread B");

    const contextB = deps.getEnrichedContext({
      agentId: "agent-1",
      messengerChannel: "discord",
      messengerTargetId: "thread:B",
    });

    expect(contextB).toContain("Message in thread B");
    expect(contextB).not.toContain("Message in thread A");
  });
});
