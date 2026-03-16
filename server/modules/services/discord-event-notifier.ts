/**
 * Discord step-by-step event notifier.
 *
 * Routes typed agent lifecycle events to the correct Discord channels via rich
 * embeds. Channel targets are resolved dynamically from whatever sessions are
 * configured in Gateway Settings (messengerChannels.discord) — nothing is
 * hardcoded. Silent no-op if Discord is not configured or a channel is absent.
 *
 * All sends are fire-and-forget (errors are logged, never thrown).
 */

import { fetchWithDiscordRetry } from "../../gateway/client.ts";
import { buildRichEmbed, parseMessageForEmbed } from "./discord-embed-utils.ts";
import { decryptMessengerTokenForRuntime } from "../../messenger/token-crypto.ts";

const SETTINGS_KEY = "messengerChannels";
const SPEECH_THROTTLE_MS = 30_000;

// In-memory per-agent throttle for meeting speech events
const speechThrottleMap = new Map<string, number>();
let speechThrottleTableReady = false;

function ensureSpeechThrottleTable(db: any): void {
  if (speechThrottleTableReady) return;
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS discord_speech_throttle (
        agent_id TEXT PRIMARY KEY REFERENCES agents(id) ON DELETE CASCADE,
        last_sent_at INTEGER NOT NULL
      )
    `);
    speechThrottleTableReady = true;
  } catch {
    // ignore and fall back to in-memory throttle only
  }
}

function getLastSpeechThrottleAt(db: any, agentId: string): number {
  const memoryTs = speechThrottleMap.get(agentId) ?? 0;
  try {
    ensureSpeechThrottleTable(db);
    const row = db
      .prepare("SELECT last_sent_at FROM discord_speech_throttle WHERE agent_id = ?")
      .get(agentId) as { last_sent_at?: number } | undefined;
    return Math.max(memoryTs, Number(row?.last_sent_at ?? 0));
  } catch {
    return memoryTs;
  }
}

function setLastSpeechThrottleAt(db: any, agentId: string, ts: number): void {
  speechThrottleMap.set(agentId, ts);
  try {
    ensureSpeechThrottleTable(db);
    db.prepare(`
      INSERT INTO discord_speech_throttle (agent_id, last_sent_at)
      VALUES (?, ?)
      ON CONFLICT(agent_id) DO UPDATE SET last_sent_at = excluded.last_sent_at
    `).run(agentId, ts);
  } catch {
    // ignore and rely on in-memory fallback
  }
}

// ─── Event union ────────────────────────────────────────────────────────────

export type DiscordStepEvent =
  | { type: "agent_spawned"; agentId: string; taskTitle: string; taskId: string }
  | { type: "meeting_kickoff"; taskId: string; leaderIds: string[]; phase: "kickoff" | "review" }
  | { type: "meeting_speech"; agentId: string; line: string; phase: "kickoff" | "review" }
  | { type: "meeting_dismissed"; taskId: string }
  | { type: "subtask_created"; subtaskTitle: string; assignedAgentId: string; parentTaskTitle: string }
  | { type: "task_review"; agentId: string; taskTitle: string; taskId: string }
  | { type: "review_approved"; taskId: string; taskTitle: string }
  | { type: "review_rejected"; taskId: string; taskTitle: string; reason?: string }
  | { type: "task_done"; agentId: string; taskTitle: string; taskId: string }
  | { type: "task_failed"; taskTitle: string; taskId: string; error?: string }
  | { type: "ceo_office_called"; taskId: string; leaderIds: string[] };

// ─── Types ──────────────────────────────────────────────────────────────────

export type AgentInfo = { name: string; emoji: string };
export type TaskInfo = { title: string };

export type DiscordSession = {
  name: string;
  targetId: string;
  enabled: boolean;
  agentId?: string;
  token?: string;
};

export type DiscordConfig = {
  token: string;
  sessions: DiscordSession[];
};

export type ChannelRoutes = {
  byAgent: Map<string, { channelId: string; token: string }>; // agentId → { channelId, token }
  byName: Map<string, { channelId: string; token: string }>;  // normalised session name → { channelId, token }
};

// ─── Embed colors ───────────────────────────────────────────────────────────

export const EVENT_COLORS: Record<DiscordStepEvent["type"], number> = {
  agent_spawned:     0x5865F2,
  meeting_kickoff:   0x5792F2,
  meeting_speech:    0x72767D,
  meeting_dismissed: 0x99AAB5,
  subtask_created:   0x7C3AED,
  task_review:       0xFEE75C,
  review_approved:   0x57F287,
  review_rejected:   0xED4245,
  task_done:         0x57F287,
  task_failed:       0xED4245,
  ceo_office_called: 0xC9A84C,
};

// ─── DB helpers ─────────────────────────────────────────────────────────────

function loadDiscordConfig(db: any): DiscordConfig | null {
  try {
    const row = db
      .prepare("SELECT value FROM settings WHERE key = ?")
      .get(SETTINGS_KEY) as { value: string } | undefined;
    if (!row?.value) return null;

    const parsed = JSON.parse(row.value) as Record<string, unknown>;
    const discord = parsed["discord"] as
      | { token?: string; sessions?: unknown[] }
      | undefined;

    const globalToken = discord?.token ? decryptMessengerTokenForRuntime("discord", discord.token) : "";

    const sessions: DiscordSession[] = (discord?.sessions ?? [])
      .filter((s): s is Record<string, unknown> => typeof s === "object" && s !== null)
      .map((s) => {
         const sessionToken = s["token"] ? decryptMessengerTokenForRuntime("discord", String(s["token"])) : "";
         return {
           name: String(s["name"] ?? ""),
           targetId: String(s["targetId"] ?? ""),
           enabled: s["enabled"] !== false,
           agentId: s["agentId"] ? String(s["agentId"]) : undefined,
           token: sessionToken || globalToken,
         };
      })
      .filter((s) => Boolean(s.targetId) && s.enabled);

    if (!globalToken && sessions.length === 0) return null;

    return { token: globalToken, sessions };
  } catch {
    return null;
  }
}

function getAgent(db: any, agentId: string): AgentInfo {
  try {
    const row = db
      .prepare("SELECT name, avatar_emoji FROM agents WHERE id = ?")
      .get(agentId) as { name: string; avatar_emoji: string | null } | undefined;
    return { name: row?.name ?? "Agent", emoji: row?.avatar_emoji ?? "🤖" };
  } catch {
    return { name: "Agent", emoji: "🤖" };
  }
}

function getTask(db: any, taskId: string): TaskInfo {
  try {
    const row = db
      .prepare("SELECT title FROM tasks WHERE id = ?")
      .get(taskId) as { title: string } | undefined;
    return { title: row?.title ?? taskId };
  } catch {
    return { title: taskId };
  }
}

function getManyAgents(db: any, agentIds: string[]): AgentInfo[] {
  return agentIds.map((id) => getAgent(db, id));
}

// ─── Channel routing ────────────────────────────────────────────────────────

function normaliseSessionName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[🎉📣🚨📋⚙️🧩📊🔧📈👑🤖⭐]/gu, "")
    .trim();
}

function buildRoutes(sessions: DiscordSession[]): ChannelRoutes {
  const byAgent = new Map<string, { channelId: string; token: string }>();
  const byName = new Map<string, { channelId: string; token: string }>();
  for (const s of sessions) {
    const route = { channelId: s.targetId, token: s.token || "" };
    if (s.agentId) byAgent.set(s.agentId, route);
    if (s.name) byName.set(normaliseSessionName(s.name), route);
  }
  return { byAgent, byName };
}

function resolveChannels(event: DiscordStepEvent, routes: ChannelRoutes): Array<{ channelId: string; token: string }> {
  const map = new Map<string, string>(); // channelId -> token

  const addAgent = (agentId: string) => {
    const ch = routes.byAgent.get(agentId);
    if (ch) {
      map.set(ch.channelId, ch.token);
      return true;
    }
    return false;
  };
  const addNamed = (name: string) => {
    const ch = routes.byName.get(normaliseSessionName(name));
    if (ch) {
      map.set(ch.channelId, ch.token);
      return true;
    }
    return false;
  };

  const addGeneral = () => {
    if (addNamed("announcements")) return;
    if (addNamed("tasks")) return;
    if (addNamed("general")) return;
  };

  switch (event.type) {
    case "agent_spawned":
      if (!addAgent(event.agentId)) addGeneral();
      break;
    case "meeting_kickoff":
    case "ceo_office_called":
      for (const id of event.leaderIds) addAgent(id);
      if (!addNamed("ceo-briefings")) addGeneral();
      break;
    case "meeting_speech":
      addAgent(event.agentId);
      if (map.size === 0 && !addNamed("ceo-briefings")) addGeneral();
      break;
    case "meeting_dismissed":
      if (!addNamed("ceo-briefings")) addGeneral();
      break;
    case "subtask_created":
      addAgent(event.assignedAgentId);
      addNamed("tasks"); // Notify tasks channel as well
      if (map.size === 0) addGeneral();
      break;
    case "task_review":
      if (!addAgent(event.agentId)) addNamed("code-review");
      addGeneral();
      break;
    case "review_approved":
      addNamed("decisions-log");
      addGeneral();
      break;
    case "review_rejected":
      addNamed("code-review");
      addGeneral();
      break;
    case "task_done":
      addNamed("announcements");
      addGeneral();
      break;
    case "task_failed":
      addNamed("incidents");
      addGeneral();
      break;
  }

  return Array.from(map.entries()).map(([channelId, token]) => ({ channelId, token }));
}

// ─── Embed builder ──────────────────────────────────────────────────────────

function buildEmbed(event: DiscordStepEvent, db: any): any[] {
  const color = EVENT_COLORS[event.type];

  switch (event.type) {
    case "agent_spawned": {
      const agent = getAgent(db, event.agentId);
      return buildRichEmbed({
        description: `**@${agent.name}** (${agent.emoji}) has started working`,
        color,
        fields: [{ name: "Task", value: `\`${event.taskTitle}\``, inline: false }],
        meta: { sender_name: agent.name },
        footerPrefix: "🚀 Agent Spawned",
      });
    }

    case "meeting_kickoff": {
      const task = getTask(db, event.taskId);
      const agents = getManyAgents(db, event.leaderIds);
      const attendees = agents.map((a) => `**@${a.name}** ${a.emoji}`).join(", ");
      const phaseLabel = event.phase === "review" ? "Review" : "Kickoff";
      return buildRichEmbed({
        description: `**${agents.length}** leader${agents.length !== 1 ? "s" : ""} convened for **${phaseLabel}**`,
        color,
        fields: [
          { name: "Task", value: `\`${task.title}\``, inline: false },
          { name: "Attendees", value: attendees || "—", inline: false },
        ],
        footerPrefix: "🏛️ Meeting Started",
      });
    }

    case "meeting_speech": {
      const agent = getAgent(db, event.agentId);
      const { description, thinkingText, fields } = parseMessageForEmbed(event.line);
      return buildRichEmbed({
        description,
        thinkingText,
        fields,
        color,
        meta: { sender_name: agent.name, agent_status: event.phase === "review" ? "Reviewing" : "Planning" },
        footerPrefix: `${agent.emoji} ${agent.name}`,
      });
    }

    case "meeting_dismissed": {
      const task = getTask(db, event.taskId);
      return buildRichEmbed({
        description: `Leaders dismissed from CEO Office for task: \`${task.title}\``,
        color,
        footerPrefix: "👋 Meeting Concluded",
      });
    }

    case "subtask_created": {
      const agent = getAgent(db, event.assignedAgentId);
      return buildRichEmbed({
        description: `Delegated to **@${agent.name}** ${agent.emoji}`,
        color,
        fields: [
          { name: "Subtask", value: `\`${event.subtaskTitle}\``, inline: false },
          { name: "Parent Task", value: `\`${event.parentTaskTitle}\``, inline: false },
        ],
        meta: { sender_name: agent.name },
        footerPrefix: "📋 Subtask Assigned",
      });
    }

    case "task_review": {
      const agent = getAgent(db, event.agentId);
      return buildRichEmbed({
        description: `**@${agent.name}** ${agent.emoji} completed work — awaiting leader review`,
        color,
        fields: [{ name: "Task", value: `\`${event.taskTitle}\``, inline: false }],
        meta: { sender_name: agent.name },
        footerPrefix: "🔍 Task Entering Review",
      });
    }

    case "review_approved":
      return buildRichEmbed({
        description: `All leaders approved — task is complete: \`${event.taskTitle}\``,
        color,
        footerPrefix: "✅ Task Approved",
      });

    case "review_rejected":
      return buildRichEmbed({
        description: event.reason ? `Reason: ${event.reason}` : "Task sent back for revision",
        color,
        fields: [{ name: "Task", value: `\`${event.taskTitle}\``, inline: false }],
        footerPrefix: "❌ Task Rejected",
      });

    case "task_done": {
      const agent = getAgent(db, event.agentId);
      return buildRichEmbed({
        description: `**@${agent.name}** ${agent.emoji} finished the task: \`${event.taskTitle}\``,
        color,
        meta: { sender_name: agent.name },
        footerPrefix: "✅ Task Completed",
      });
    }

    case "task_failed":
      return buildRichEmbed({
        description: event.error ? `Error: \`${event.error}\`` : "Task exited with an error",
        color,
        fields: [{ name: "Task", value: `\`${event.taskTitle}\``, inline: false }],
        footerPrefix: "🚨 Task Failed",
      });

    case "ceo_office_called": {
      const task = getTask(db, event.taskId);
      const agents = getManyAgents(db, event.leaderIds);
      const names = agents.map((a) => `**@${a.name}** ${a.emoji}`).join(", ");
      return buildRichEmbed({
        description: `Leaders summoned for strategic review of task: \`${task.title}\``,
        color,
        fields: [{ name: "Leaders", value: names || "—", inline: false }],
        footerPrefix: "👑 CEO Office Called",
      });
    }
  }
}

// ─── Discord HTTP send ───────────────────────────────────────────────────────

async function postEmbeds(token: string, channelId: string, embeds: any[]): Promise<void> {
  const r = await fetchWithDiscordRetry(`https://discord.com/api/v10/channels/${encodeURIComponent(channelId)}/messages`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bot ${token}`,
    },
    body: JSON.stringify({ embeds }),
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`discord embed failed (${r.status})${detail ? `: ${detail}` : ""}`);
  }
}

// ─── Public API ─────────────────────────────────────────────────────────────

/**
 * Fire-and-forget Discord step notification. Call from any lifecycle hook.
 * Never throws — all errors are logged to stderr only.
 */
export function notifyDiscordStep(event: DiscordStepEvent, db: any): void {
  // Throttle meeting speeches: max 1 post per agent per 30 seconds
  if (event.type === "meeting_speech") {
    const now = Date.now();
    const lastSent = getLastSpeechThrottleAt(db, event.agentId);
    if (now - lastSent < SPEECH_THROTTLE_MS) return;
    setLastSpeechThrottleAt(db, event.agentId, now);
  }

  const config = loadDiscordConfig(db);
  if (!config) return;

  const routes = buildRoutes(config.sessions);
  const channels = resolveChannels(event, routes);
  if (channels.length === 0) return;

  const embeds = buildEmbed(event, db);

  for (const { channelId, token } of channels) {
    if (!token) continue;
    postEmbeds(token, channelId, embeds).catch((err: unknown) => {
      console.error(
        `[discord-event-notifier] failed to post ${event.type}:`,
        err instanceof Error ? err.message : err,
      );
    });
  }
}
