import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";

function createDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE agents (id TEXT PRIMARY KEY, name TEXT NOT NULL, avatar_emoji TEXT);
    CREATE TABLE tasks (id TEXT PRIMARY KEY, title TEXT NOT NULL);
  `);
  db.prepare("INSERT INTO agents (id, name, avatar_emoji) VALUES (?, ?, ?)")
    .run("agent-1", "Planner", ":)");
  db.prepare("INSERT INTO tasks (id, title) VALUES (?, ?)")
    .run("task-1", "Test Task");
  db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)")
    .run(
      "messengerChannels",
      JSON.stringify({
        discord: {
          token: "discord-token",
          sessions: [{ name: "ceo-briefings", targetId: "123", enabled: true }],
        },
      }),
    );
  return db;
}

describe("notifyDiscordStep", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("persists meeting speech throttles so a fresh module import still suppresses duplicate sends", async () => {
    const db = createDb();
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock as unknown as typeof fetch);

    const moduleA = await import("./discord-event-notifier.ts");
    moduleA.notifyDiscordStep(
      { type: "meeting_speech", agentId: "agent-1", line: "STATUS: Active", phase: "kickoff" },
      db,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.resetModules();
    const moduleB = await import("./discord-event-notifier.ts");
    moduleB.notifyDiscordStep(
      { type: "meeting_speech", agentId: "agent-1", line: "STATUS: Active again", phase: "kickoff" },
      db,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const row = db.prepare("SELECT last_sent_at FROM discord_speech_throttle WHERE agent_id = ?").get("agent-1") as
      | { last_sent_at?: number }
      | undefined;
    expect(typeof row?.last_sent_at).toBe("number");
    db.close();
  });
});
