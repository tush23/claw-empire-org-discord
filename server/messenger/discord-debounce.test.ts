import { DatabaseSync } from "node:sqlite";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildMessengerTokenKey } from "./token-hint.ts";

const ORIGINAL_ENV = { ...process.env };

function createTestDb(options?: { messenger_channels?: unknown }): string {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "claw-empire-discord-debounce-test-"));
  const dbPath = path.join(tmpDir, "test.sqlite");
  const db = new DatabaseSync(dbPath);
  try {
    db.exec("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)");
    if (options && Object.prototype.hasOwnProperty.call(options, "messenger_channels")) {
      db.prepare(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      ).run("messenger_channels", JSON.stringify(options.messenger_channels ?? {}));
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

describe("Discord Receiver Debounce (Burst Handling)", () => {
  let receiver: any;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    if (receiver) {
      receiver.resetDiscordReceiverState();
    }
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("should concatenate multiple messages from the same user within the debounce window", async () => {
    const dbPath = createTestDb({
      messenger_channels: {
        discord: {
          token: "dc-token",
          receiveEnabled: true,
          sessions: [{ id: "dc-1", name: "Ops", targetId: "123", enabled: true }],
        },
      },
    });

    receiver = await importReceiverModule({
      DB_PATH: dbPath,
      INBOX_WEBHOOK_SECRET: "inbox-secret",
    });

    const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/inbox")) {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify([]), { status: 200, headers: { "content-type": "application/json" } });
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

    // Initial poll to set cursor
    db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run(
      "discordReceiverCursor",
      JSON.stringify({
        [`${buildMessengerTokenKey("discord", "dc-token")}:123`]: "100",
      }),
    );

    // First message at T=0
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify([{ id: "101", content: "Hello", author: { id: "u-1", username: "user1", bot: false } }]),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    await receiver.pollDiscordReceiverOnce({ db, status, fetchImpl: fetchMock as any });

    // Advance 2 seconds, second message at T=2
    vi.advanceTimersByTime(2000);
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify([{ id: "102", content: "World", author: { id: "u-1", username: "user1", bot: false } }]),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    await receiver.pollDiscordReceiverOnce({ db, status, fetchImpl: fetchMock as any });

    // Advance 5 seconds (total 7s), which is > 3.5s from last message
    await vi.advanceTimersByTimeAsync(5000);

    // Check if inbox was called with concatenated text
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/inbox"),
      expect.objectContaining({
        body: expect.stringContaining('"text":"Hello\\nWorld"'),
      }),
    );
  });

  it("should enforce a cooldown window after a burst is processed", async () => {
    const dbPath = createTestDb({
      messenger_channels: {
        discord: {
          token: "dc-token",
          receiveEnabled: true,
          sessions: [{ id: "dc-1", name: "Ops", targetId: "123", enabled: true }],
        },
      },
    });

    receiver = await importReceiverModule({
      DB_PATH: dbPath,
      INBOX_WEBHOOK_SECRET: "inbox-secret",
    });

    const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/inbox")) {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify([]), { status: 200, headers: { "content-type": "application/json" } });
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

    // Initial poll to set cursor
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify([{ id: "100", content: "Init", author: { id: "u-1", username: "user1", bot: false } }]),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    await receiver.pollDiscordReceiverOnce({ db, status, fetchImpl: fetchMock as any });
    await vi.advanceTimersByTimeAsync(5000); // flush it
    fetchMock.mockClear();

    // 1. Send first message
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify([{ id: "101", content: "Burst message", author: { id: "u-1", username: "user1", bot: false } }]),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    await receiver.pollDiscordReceiverOnce({ db, status, fetchImpl: fetchMock as any });

    // 2. Advance just past the debounce window — flush fires and cooldown starts (~3500ms)
    await vi.advanceTimersByTimeAsync(3600);

    // Verify first burst forwarded
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/api/inbox"), expect.anything());
    fetchMock.mockClear();

    // 3. Send message immediately during the 500ms cooldown window
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify([{ id: "102", content: "Spam message", author: { id: "u-1", username: "user1", bot: false } }]),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    await receiver.pollDiscordReceiverOnce({ db, status, fetchImpl: fetchMock as any });

    // 4. Try to trigger another flush — spam message should be blocked by cooldown
    await vi.advanceTimersByTimeAsync(5000);

    // Should NOT have forwarded the second message (still within 500ms cooldown)
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining("/api/inbox"), expect.anything());
  });
});
