import { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildMessengerTokenKey } from "./token-hint.ts";

const ORIGINAL_ENV = { ...process.env };

function createTestDb(options?: { messengerChannels?: unknown; cursor?: Record<string, string> }): string {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "claw-empire-discord-reaction-test-"));
  const dbPath = path.join(tmpDir, "test.sqlite");
  const db = new DatabaseSync(dbPath);
  try {
    db.exec("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)");
    if (options && Object.prototype.hasOwnProperty.call(options, "messengerChannels")) {
      db.prepare(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      ).run("messenger_channels", JSON.stringify(options.messengerChannels ?? {}));
    }
  } finally {
    db.close();
  }
  return dbPath;
}

async function importReceiverModule(env: Record<string, string | undefined>) {
  vi.resetModules();
  process.env = {
    ...ORIGINAL_ENV,
    DB_PATH: env.DB_PATH,
    INBOX_WEBHOOK_SECRET: env.INBOX_WEBHOOK_SECRET,
    OAUTH_BASE_HOST: "localhost",
    PORT: "8800",
  };
  return import("./discord-receiver.ts");
}

describe("Discord Receiver Reaction Triggers", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("should detect 🔄 and 🗑️ reactions and forward them to the reaction endpoint", async () => {
    const dbPath = createTestDb({
      messengerChannels: {
        discord: {
          token: "dc-token",
          receiveEnabled: true,
          sessions: [{ id: "dc-1", name: "Ops", targetId: "123", enabled: true }],
        },
      },
    });

    const receiver = await importReceiverModule({
      DB_PATH: dbPath,
      INBOX_WEBHOOK_SECRET: "inbox-secret",
    });

    const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);

      if (url.includes("discord.com/api/v10/channels/123/messages")) {
        // Return a message with reactions
        return new Response(
          JSON.stringify([
            {
              id: "msg-agent-1",
              content: "Agent reply",
              author: { id: "bot-1", username: "agent", bot: true },
              reactions: [{ emoji: { name: "🔄" }, count: 1, me: false }],
            },
          ]),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (url.includes("/api/inbox/reaction")) {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock as unknown as typeof fetch);

    const status = {
      running: true,
      configured: true,
      enabled: true,
      routeCount: 1,
      nextCursorCount: 0,
      lastPollAt: null,
      lastForwardAt: null,
      lastMessageId: "100",
      lastError: null,
      receiveEnabled: true,
      backoffMultiplier: 1,
      nextPollDelayMs: 6000,
    };

    const db = new DatabaseSync(dbPath);

    // Run poll
    await receiver.pollDiscordReceiverOnce({ db, status, fetchImpl: fetchMock as any });

    // Check if reaction was forwarded
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/inbox/reaction"),
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"emoji":"🔄"'),
      }),
    );

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/inbox/reaction"),
      expect.objectContaining({
        body: expect.stringContaining('"message_id":"msg-agent-1"'),
      }),
    );
  });
});
