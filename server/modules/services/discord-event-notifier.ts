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

const SETTINGS_KEY = "messengerChannels";
const SPEECH_THROTTLE_MS = 30_000;

// In-memory per-agent throttle for meeting speech events
const speechThrottleMap = new Map<string, number>();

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

type AgentInfo = { name: string; emoji: string };
type TaskInfo = { title: string };

type DiscordSession = {
  name: string;
  targetId: string;
  enabled: boolean;
  agentId?: string;
};

type DiscordConfig = {
  token: string;
  sessions: DiscordSession[];
};

type ChannelRoutes = {
  byAgent: Map<string, string>; // agentId → channelId
  byName: Map<string, string>;  // normalised session name → channelId
};

// ─── Embed colors ───────────────────────────────────────────────────────────

const EVENT_COLORS: Record<DiscordStepEvent["type"], number> = {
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
    if (!discord?.token) return null;

    const sessions: DiscordSession[] = (discord.sessions ?? [])
      .filter((s): s is Record<string, unknown> => typeof s === "object" && s !== null)
      .map((s) => ({
        name: String(s["name"] ?? ""),
        targetId: String(s["targetId"] ?? ""),
        enabled: s["enabled"] !== false,
        agentId: s["agentId"] ? String(s["agentId"]) : undefined,
      }))
      .filter((s) => Boolean(s.targetId) && s.enabled);

    return { token: discord.token, sessions };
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
  const byAgent = new Map<string, string>();
  const byName = new Map<string, string>();
  for (const s of sessions) {
    if (s.agentId) byAgent.set(s.agentId, s.targetId);
    if (s.name) byName.set(normaliseSessionName(s.name), s.targetId);
  }
  return { byAgent, byName };
}

function resolveChannels(event: DiscordStepEvent, routes: ChannelRoutes): string[] {
  const ids = new Set<string>();

  const addAgent = (agentId: string) => {
    const ch = routes.byAgent.get(agentId);
    if (ch) {
      ids.add(ch);
      return true;
    }
    return false;
  };
  const addNamed = (name: string) => {
    const ch = routes.byName.get(normaliseSessionName(name));
    if (ch) {
      ids.add(ch);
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
    case "meeting_speech":
    case "meeting_dismissed":
    case "ceo_office_called":
      if (!addNamed("ceo-briefings")) addGeneral();
      break;
    case "subtask_created":
      if (!addAgent(event.assignedAgentId)) addGeneral();
      break;
    case "task_review":
      if (!addAgent(event.agentId)) addNamed("code-review");
      break;
    case "review_approved":
      if (!addNamed("decisions-log")) addGeneral();
      break;
    case "review_rejected":
      addNamed("code-review");
      break;
    case "task_done":
      if (!addNamed("announcements")) addGeneral();
      break;
    case "task_failed":
      if (!addNamed("incidents")) addGeneral();
      break;
  }

  return [...ids];
}

// ─── Embed builder ──────────────────────────────────────────────────────────

function buildEmbed(event: DiscordStepEvent, db: any): object {
  const ts = new Date().toISOString();
  const color = EVENT_COLORS[event.type];

  switch (event.type) {
    case "agent_spawned": {
      const agent = getAgent(db, event.agentId);
      return {
        title: "🚀 Agent Spawned",
        description: `**@${agent.name}** (${agent.emoji}) has started working`,
        color,
        fields: [
          { name: "Task", value: `\`${event.taskTitle}\``, inline: false },
        ],
        timestamp: ts,
        footer: { text: `Claw Empire • ${agent.name}` },
      };
    }

    case "meeting_kickoff": {
      const task = getTask(db, event.taskId);
      const agents = getManyAgents(db, event.leaderIds);
      const attendees = agents.map((a) => `**@${a.name}** ${a.emoji}`).join(", ");
      const phaseLabel = event.phase === "review" ? "Review" : "Kickoff";
      return {
        title: `🏛️ ${event.phase === "review" ? "Review" : "Planning"} Meeting Started`,
        description: `**${agents.length}** leader${agents.length !== 1 ? "s" : ""} convened`,
        color,
        fields: [
          { name: "Task", value: `\`${task.title}\``, inline: false },
          { name: "Attendees", value: attendees || "—", inline: false },
          { name: "Phase", value: phaseLabel, inline: true },
        ],
        timestamp: ts,
        footer: { text: "Claw Empire • CEO Office" },
      };
    }

    case "meeting_speech": {
      const agent = getAgent(db, event.agentId);
      return {
        title: `${agent.emoji} ${agent.name}`,
        description: event.line,
        color,
        fields: [
          { name: "Phase", value: event.phase === "review" ? "Review" : "Kickoff", inline: true },
        ],
        timestamp: ts,
        footer: { text: "Claw Empire • CEO Office" },
      };
    }

    case "meeting_dismissed": {
      const task = getTask(db, event.taskId);
      return {
        title: "👋 Meeting Concluded",
        description: "Leaders dismissed from CEO Office",
        color,
        fields: [
          { name: "Task", value: `\`${task.title}\``, inline: false },
        ],
        timestamp: ts,
        footer: { text: "Claw Empire • CEO Office" },
      };
    }

    case "subtask_created": {
      const agent = getAgent(db, event.assignedAgentId);
      return {
        title: "📋 Subtask Assigned",
        description: `Delegated to **@${agent.name}** ${agent.emoji}`,
        color,
        fields: [
          { name: "Subtask", value: `\`${event.subtaskTitle}\``, inline: false },
          { name: "Parent Task", value: `\`${event.parentTaskTitle}\``, inline: false },
        ],
        timestamp: ts,
        footer: { text: `Claw Empire • ${agent.name}` },
      };
    }

    case "task_review": {
      const agent = getAgent(db, event.agentId);
      return {
        title: "🔍 Task Entering Review",
        description: `**@${agent.name}** ${agent.emoji} completed work — awaiting leader review`,
        color,
        fields: [
          { name: "Task", value: `\`${event.taskTitle}\``, inline: false },
        ],
        timestamp: ts,
        footer: { text: `Claw Empire • ${agent.name}` },
      };
    }

    case "review_approved":
      return {
        title: "✅ Task Approved",
        description: "All leaders approved — task is complete",
        color,
        fields: [
          { name: "Task", value: `\`${event.taskTitle}\``, inline: false },
        ],
        timestamp: ts,
        footer: { text: "Claw Empire • Review" },
      };

    case "review_rejected":
      return {
        title: "❌ Task Rejected",
        description: event.reason ? `Reason: ${event.reason}` : "Task sent back for revision",
        color,
        fields: [
          { name: "Task", value: `\`${event.taskTitle}\``, inline: false },
        ],
        timestamp: ts,
        footer: { text: "Claw Empire • Review" },
      };

    case "task_done": {
      const agent = getAgent(db, event.agentId);
      return {
        title: "✅ Task Completed",
        description: `**@${agent.name}** ${agent.emoji} finished the task`,
        color,
        fields: [
          { name: "Task", value: `\`${event.taskTitle}\``, inline: false },
        ],
        timestamp: ts,
        footer: { text: `Claw Empire • ${agent.name}` },
      };
    }

    case "task_failed":
      return {
        title: "🚨 Task Failed",
        description: event.error ? `Error: \`${event.error}\`` : "Task exited with an error",
        color,
        fields: [
          { name: "Task", value: `\`${event.taskTitle}\``, inline: false },
        ],
        timestamp: ts,
        footer: { text: "Claw Empire • Incidents" },
      };

    case "ceo_office_called": {
      const task = getTask(db, event.taskId);
      const agents = getManyAgents(db, event.leaderIds);
      const names = agents.map((a) => `**@${a.name}** ${a.emoji}`).join(", ");
      return {
        title: "👑 CEO Office Called",
        description: "Leaders summoned for strategic review",
        color,
        fields: [
          { name: "Task", value: `\`${task.title}\``, inline: false },
          { name: "Leaders", value: names || "—", inline: false },
        ],
        timestamp: ts,
        footer: { text: "Claw Empire • CEO Office" },
      };
    }
  }
}

// ─── Discord HTTP send ───────────────────────────────────────────────────────

async function postEmbed(token: string, channelId: string, embed: object): Promise<void> {
  const r = await fetch(
    `https://discord.com/api/v10/channels/${encodeURIComponent(channelId)}/messages`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bot ${token}`,
      },
      body: JSON.stringify({ embeds: [embed] }),
    },
  );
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
    const lastSent = speechThrottleMap.get(event.agentId) ?? 0;
    if (Date.now() - lastSent < SPEECH_THROTTLE_MS) return;
    speechThrottleMap.set(event.agentId, Date.now());
  }

  const config = loadDiscordConfig(db);
  if (!config) return;

  const routes = buildRoutes(config.sessions);
  const channelIds = resolveChannels(event, routes);
  if (channelIds.length === 0) return;

  const embed = buildEmbed(event, db);

  for (const channelId of channelIds) {
    postEmbed(config.token, channelId, embed).catch((err: unknown) => {
      console.error(
        `[discord-event-notifier] failed to post ${event.type}:`,
        err instanceof Error ? err.message : err,
      );
    });
  }
}
