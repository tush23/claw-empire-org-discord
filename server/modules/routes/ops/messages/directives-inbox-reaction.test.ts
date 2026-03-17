import { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

// Mock the runtime config before importing the routes
vi.mock("../../../../config/runtime.ts", async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    INBOX_WEBHOOK_SECRET: "test-secret",
    OAUTH_BASE_HOST: "localhost",
    PORT: "8800",
  };
});

import { registerDirectiveAndInboxRoutes } from "./directives-inbox-routes.ts";

describe("Directives Inbox Reaction API", () => {
  let db: DatabaseSync;
  let app: express.Express;
  const SECRET = "test-secret";

  beforeEach(() => {
    db = new DatabaseSync(":memory:");
    db.exec(`
      CREATE TABLE agents (id TEXT PRIMARY KEY, name TEXT, department_id TEXT, status TEXT);
      CREATE TABLE messages (
        id TEXT PRIMARY KEY,
        sender_type TEXT,
        sender_id TEXT,
        receiver_type TEXT,
        receiver_id TEXT,
        content TEXT,
        message_type TEXT,
        task_id TEXT,
        messenger_channel TEXT,
        messenger_target_id TEXT,
        messenger_message_id TEXT,
        idempotency_key TEXT,
        created_at INTEGER
      );
      CREATE TABLE discord_processed_reactions (
        message_id TEXT NOT NULL,
        emoji TEXT NOT NULL,
        user_id TEXT NOT NULL,
        processed_at INTEGER DEFAULT (unixepoch()*1000),
        PRIMARY KEY (message_id, emoji, user_id)
      );
    `);

    app = express();
    app.use(express.json());

    const ctx: any = { app, db, broadcast: vi.fn() };
    const deps: any = {
      IdempotencyConflictError: class extends Error {},
      StorageBusyError: class extends Error {},
      enforceDirectiveProjectBinding: false,
      resolveMessageIdempotencyKey: () => "key",
      recordMessageIngressAuditOr503: () => true,
      insertMessageWithIdempotency: vi.fn(),
      recordAcceptedIngressAuditOrRollback: () => true,
      normalizeTextField: (s: any) => String(s || ""),
      scheduleAnnouncementReplies: vi.fn(),
      analyzeDirectivePolicy: vi.fn(),
      shouldExecuteDirectiveDelegation: () => false,
      findTeamLeader: vi.fn(),
      handleTaskDelegation: vi.fn(),
      scheduleAgentReply: vi.fn(),
      resetDirectChatState: vi.fn(),
      deleteMessengerMessage: vi.fn().mockResolvedValue(undefined),
      sendMessengerReaction: vi.fn().mockResolvedValue(undefined),
      detectMentions: () => ({ agentIds: [], deptIds: [] }),
    };

    registerDirectiveAndInboxRoutes(ctx, deps);
  });

  it("should delete a message when 🗑️ reaction is received", async () => {
    const res = await request(app)
      .post("/api/inbox/reaction")
      .set("x-inbox-secret", SECRET)
      .send({
        channel: "discord",
        target_id: "chan-1",
        message_id: "msg-1",
        emoji: "🗑️",
        user_id: "user-1"
      });

    expect(res.status).toBe(200);
    expect(res.body.action).toBe("deleted");
    
    // Check if record exists in processed reactions
    const processed = db.prepare("SELECT 1 FROM discord_processed_reactions WHERE message_id = ?").get("msg-1");
    expect(processed).toBeDefined();
  });

  it("should trigger regeneration when 🔄 reaction is received", async () => {
    // 1. Insert original CEO message
    db.prepare(`
      INSERT INTO messages (id, sender_type, content, messenger_channel, messenger_target_id, messenger_message_id, created_at)
      VALUES (?, 'ceo', ?, 'discord', 'chan-1', ?, ?)
    `).run("id-1", "Original Request", "orig-msg-1", 1000);

    // 2. Insert Agent reply
    db.prepare(`
      INSERT INTO messages (id, sender_type, sender_id, content, messenger_channel, messenger_target_id, messenger_message_id, created_at)
      VALUES (?, 'agent', ?, ?, 'discord', 'chan-1', ?, ?)
    `).run("id-2", "agent-1", "Agent Response", "agent-msg-1", 2000);

    const res = await request(app)
      .post("/api/inbox/reaction")
      .set("x-inbox-secret", SECRET)
      .send({
        channel: "discord",
        target_id: "chan-1",
        message_id: "agent-msg-1",
        emoji: "🔄",
        user_id: "user-1"
      });

    expect(res.status).toBe(200);
    expect(res.body.action).toBe("regenerated");
  });
});
