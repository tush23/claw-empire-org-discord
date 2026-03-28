import { DatabaseSync } from "node:sqlite";
import { OAUTH_BASE_HOST, PORT, INBOX_WEBHOOK_SECRET } from "../config/runtime.ts";
import { buildMessengerSourceWithTokenHint, buildMessengerTokenKey } from "./token-hint.ts";
import { decryptMessengerTokenForRuntime } from "./token-crypto.ts";

const DISCORD_FETCH_LIMIT = 50;
const DISCORD_IDLE_DELAY_MS = 6000;
const DISCORD_ACTIVE_DELAY_MS = 2000;
const DISCORD_BURST_DEBOUNCE_MS = 3_500;
const DISCORD_USER_COOLDOWN_MS = 500; // minimal cooldown to prevent double-processing same burst

const MESSENGER_SETTINGS_KEY = "messengerChannels";

type DiscordUser = {
  id: string;
  username: string;
  global_name?: string | null;
  discriminator?: string;
  bot?: boolean;
};

type DiscordAttachment = {
  id: string;
  filename: string;
  url: string;
  proxy_url: string;
  size: number;
  content_type?: string;
};

type DiscordMessage = {
  id: string;
  content: string;
  author: DiscordUser;
  guild_id?: string;
  mentions: DiscordUser[];
  mention_roles: string[];
  attachments: DiscordAttachment[];
  reactions?: Array<{
    emoji: { name: string; id: string | null };
    count: number;
    me: boolean;
  }>;
};

type DiscordRoute = {
  routeKey: string;
  token: string;
  source: string;
  channelId: string;
};

type DiscordReceiverConfig = {
  hasToken: boolean;
  hasSession: boolean;
  receiveEnabled: boolean;
  routes: DiscordRoute[];
};

const discordMessageBuffer = new Map<string, BufferEntry>();
const discordUserCooldowns = new Map<string, number>();

export function resetDiscordReceiverState() {
  for (const entry of discordMessageBuffer.values()) {
    clearTimeout(entry.timer);
  }
  discordMessageBuffer.clear();
  discordUserCooldowns.clear();
}

type BufferedMessage = {
  route: DiscordRoute;
  message: DiscordMessage;
  fetchImpl: typeof fetch;
  roles?: Map<string, string>;
  processedText: string;
};

type BufferEntry = {
  messages: BufferedMessage[];
  timer: ReturnType<typeof setTimeout>;
};

export type DiscordReceiverStatus = {
  running: boolean;
  configured: boolean;
  receiveEnabled: boolean;
  enabled: boolean;
  routeCount: number;
  nextCursorCount: number;
  lastPollAt: number | null;
  lastForwardAt: number | null;
  lastMessageId: string | null;
  lastError: string | null;
  backoffMultiplier: number;
  nextPollDelayMs: number;
};

export type StartDiscordReceiverOptions = {
  db: DatabaseSync;
  fetchImpl?: typeof fetch;
};

type ReceiverHandle = {
  stop: () => void;
  getStatus: () => DiscordReceiverStatus;
};

const initialStatus = (): DiscordReceiverStatus => ({
  running: false,
  configured: false,
  receiveEnabled: false,
  enabled: false,
  routeCount: 0,
  nextCursorCount: 0,
  lastPollAt: null,
  lastForwardAt: null,
  lastMessageId: null,
  lastError: null,
  backoffMultiplier: 1,
  nextPollDelayMs: DISCORD_IDLE_DELAY_MS,
});

let receiverHandle: ReceiverHandle | null = null;
const runtimeCursorByStatus = new WeakMap<DiscordReceiverStatus, Map<string, string>>();
const guildRolesCache = new Map<string, { roles: Map<string, string>; expiresAt: number }>();
const GUILD_ROLES_TTL_MS = 10 * 60 * 1000; // 10 minutes

function cloneStatus(status: DiscordReceiverStatus): DiscordReceiverStatus {
  return { ...status };
}

function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readMessengerChannels(db: DatabaseSync): any {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(MESSENGER_SETTINGS_KEY) as
    | { value: string }
    | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.value);
  } catch {
    return null;
  }
}

function readCursorMap(db: DatabaseSync): Record<string, string> {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get("discordReceiverCursor") as
    | { value: string }
    | undefined;
  if (!row) return {};
  try {
    const parsed = JSON.parse(row.value);
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

function writeCursorMap(db: DatabaseSync, cursorMap: Record<string, string>) {
  const normalized: Record<string, string> = {};
  for (const [key, value] of Object.entries(cursorMap)) {
    const normalizedValue = normalizeText(value);
    if (!normalizedValue) continue;
    normalized[key] = normalizedValue;
  }
  db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run("discordReceiverCursor", JSON.stringify(normalized));
}

function resolveDiscordConfig(db: DatabaseSync): DiscordReceiverConfig {
  const messengerChannels = readMessengerChannels(db);
  const discord = messengerChannels?.discord;
  if (!discord || typeof discord !== "object") {
    return { hasToken: false, hasSession: false, receiveEnabled: !!discord?.receiveEnabled, routes: [] };
  }

  const channelToken = decryptMessengerTokenForRuntime("discord", discord.token);
  const hasToken = !!channelToken;
  const receiveEnabled = !!discord.receiveEnabled;
  const sessions = Array.isArray(discord.sessions) ? discord.sessions : [];
  const hasSession = sessions.length > 0;

  const routes: DiscordRoute[] = [];
  const tokenToChannels = new Map<string, Set<string>>();

  for (const session of sessions) {
    if (!session.enabled) continue;
    const channelId = normalizeText(session.targetId);
    if (!channelId) continue;

    const sessionToken = decryptMessengerTokenForRuntime("discord", session.token);
    const effectiveToken = sessionToken || channelToken;
    if (!effectiveToken) continue;

    const channels = tokenToChannels.get(effectiveToken) ?? new Set<string>();
    channels.add(channelId);
    tokenToChannels.set(effectiveToken, channels);

    routes.push({
      routeKey: `${buildMessengerTokenKey("discord", effectiveToken)}:${channelId}`,
      token: effectiveToken,
      source: buildMessengerSourceWithTokenHint("discord", buildMessengerTokenKey("discord", effectiveToken)),
      channelId,
    });
  }

  return { hasToken: hasToken || routes.length > 0, hasSession, receiveEnabled, routes };
}

function pickMaxSnowflake(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  if (a.length > b.length) return a;
  if (b.length > a.length) return b;
  return a > b ? a : b;
}

function compareSnowflake(a: string | null, b: string | null): number {
  if (!a && !b) return 0;
  if (!a) return -1;
  if (!b) return 1;
  if (a.length !== b.length) return a.length - b.length;
  return a.localeCompare(b);
}

function buildAuthorName(author: DiscordUser | undefined): string {
  if (!author || typeof author !== "object") {
    return "discord";
  }
  const displayName = normalizeText(author.global_name) || normalizeText(author.username) || normalizeText(author.id);
  const discriminator = normalizeText(author.discriminator);
  if (displayName && discriminator && discriminator !== "0") {
    return `${displayName}#${discriminator}`;
  }
  return displayName || "discord";
}

class DiscordRateLimitError extends Error {
  constructor(public retryAfterMs: number) {
    super(`discord rate limited: retry after ${retryAfterMs}ms`);
    this.name = "DiscordRateLimitError";
  }
}

async function fetchDiscordMessages(params: {
  token: string;
  channelId: string;
  after?: string;
  limit?: number;
  fetchImpl: typeof fetch;
}): Promise<DiscordMessage[]> {
  const query = new URLSearchParams();
  query.set("limit", String(Math.min(Math.max(params.limit ?? DISCORD_FETCH_LIMIT, 1), 100)));
  const after = normalizeText(params.after);
  if (after) {
    query.set("after", after);
  }
  const response = await params.fetchImpl(
    `https://discord.com/api/v10/channels/${encodeURIComponent(params.channelId)}/messages?${query.toString()}`,
    {
      headers: {
        authorization: `Bot ${params.token}`,
      },
    },
  );
  const payload = (await response.json().catch(() => null)) as
    | { message?: string; code?: number; retry_after?: number }
    | DiscordMessage[]
    | null;

  if (response.status === 429 && !Array.isArray(payload) && payload?.retry_after) {
    throw new DiscordRateLimitError(Math.ceil(payload.retry_after * 1000));
  }

  if (!response.ok) {
    const detail = !Array.isArray(payload) ? normalizeText(payload?.message) : "";
    throw new Error(`discord fetch failed (${response.status})${detail ? `: ${detail}` : ""}`);
  }
  return Array.isArray(payload) ? payload : [];
}

async function fetchGuildRoles(token: string, guildId: string, fetchImpl: typeof fetch): Promise<Map<string, string>> {
  const cached = guildRolesCache.get(guildId);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.roles;
  }

  try {
    const response = await fetchImpl(`https://discord.com/api/v10/guilds/${encodeURIComponent(guildId)}/roles`, {
      headers: {
        authorization: `Bot ${token}`,
      },
    });
    const payload = (await response.json().catch(() => null)) as Array<{ id: string; name: string }> | null;
    if (response.ok && Array.isArray(payload)) {
      const roles = new Map<string, string>();
      for (const role of payload) {
        roles.set(role.id, role.name);
      }
      guildRolesCache.set(guildId, { roles, expiresAt: Date.now() + GUILD_ROLES_TTL_MS });
      return roles;
    }
    return cached?.roles || new Map();
  } catch (err) {
    console.warn(`[Claw-Empire] failed to fetch roles for guild ${guildId}:`, err);
    return cached?.roles || new Map();
  }
}

async function flushDiscordBurst(bufferKey: string) {
  const entry = discordMessageBuffer.get(bufferKey);
  if (!entry) return;
  discordMessageBuffer.delete(bufferKey);

  const { messages } = entry;
  if (messages.length === 0) return;

  const first = messages[0];
  const userId = first.message.author?.id;
  if (userId) {
    discordUserCooldowns.set(`${userId}:${first.route.channelId}`, Date.now() + DISCORD_USER_COOLDOWN_MS);
  }

  const combinedText = messages.map((m) => m.processedText).join("\n");

  try {
    const inboxRes = await first.fetchImpl(`http://127.0.0.1:${PORT}/api/inbox`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-inbox-secret": INBOX_WEBHOOK_SECRET,
      },
      body: JSON.stringify({
        source: first.route.source,
        message_id: first.message.id,
        author: buildAuthorName(first.message.author),
        chat: `channel:${first.route.channelId}`,
        text: combinedText,
      }),
    });

    if (!inboxRes.ok) {
      const detail = await inboxRes.text().catch(() => "");
      throw new Error(`discord inbox burst forward failed (${inboxRes.status})${detail ? `: ${detail}` : ""}`);
    }
  } catch (err) {
    console.error(`[Claw-Empire] discord inbox burst forward error:`, err);
    throw err;
  }
}

async function checkRecentDiscordReactions(params: {
  token: string;
  channelId: string;
  source: string;
  fetchImpl: typeof fetch;
}): Promise<void> {
  const messages = await fetchDiscordMessages({
    token: params.token,
    channelId: params.channelId,
    limit: 10,
    fetchImpl: params.fetchImpl,
  });

  for (const message of messages) {
    if (!message.reactions || message.reactions.length === 0) continue;

    for (const reaction of message.reactions) {
      const emoji = reaction.emoji.name;
      if (emoji === "🔄" || emoji === "🗑️") {
        try {
          const res = await params.fetchImpl(`http://127.0.0.1:${PORT}/api/inbox/reaction`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-inbox-secret": INBOX_WEBHOOK_SECRET,
            },
            body: JSON.stringify({
              channel: "discord",
              target_id: params.channelId,
              message_id: message.id,
              emoji,
              user_id: "discord-user",
            }),
          });
          if (!res.ok) {
            const detail = await res.text().catch(() => "");
            console.error(
              `[Claw-Empire] discord reaction forward failed (${res.status})${detail ? `: ${detail}` : ""}`,
            );
          }
        } catch (err) {
          console.error(`[Claw-Empire] discord reaction forward error:`, err);
        }
      }
    }
  }
}

async function forwardDiscordMessage(params: {
  route: DiscordRoute;
  message: DiscordMessage;
  fetchImpl: typeof fetch;
  roles?: Map<string, string>;
}): Promise<"forwarded" | "buffered" | "skipped" | "cooldown"> {
  const { route, message, fetchImpl, roles } = params;
  const messageId = normalizeText(message.id);
  if (!messageId) return "skipped";

  const author = message.author;
  if (author && author.bot === true) {
    return "skipped";
  }

  const userId = author?.id;
  if (userId) {
    const cooldownKey = `${userId}:${route.channelId}`;
    const cooldownUntil = discordUserCooldowns.get(cooldownKey);
    if (cooldownUntil && Date.now() < cooldownUntil) {
      return "cooldown";
    }
  }

  let text = normalizeText(message.content);

  if (Array.isArray(message.attachments) && message.attachments.length > 0) {
    const attachmentLinks = message.attachments.map((a) => `\n[Attachment: ${a.filename}](${a.proxy_url})`).join("");
    text += attachmentLinks;
  }

  if (!text.trim()) {
    return "skipped";
  }

  if (Array.isArray(message.mentions)) {
    for (const mention of message.mentions) {
      const mentionName = mention.global_name || mention.username || mention.id;
      const mentionString = `[[@${mentionName}]]`;
      text = text.replace(new RegExp(`<@!?${mention.id}>`, "g"), mentionString);
    }
  }

  if (roles && Array.isArray(message.mention_roles)) {
    for (const roleId of message.mention_roles) {
      const roleName = roles.get(roleId);
      if (roleName) {
        text = text.replace(new RegExp(`<@&${roleId}>`, "g"), `[[@${roleName}]]`);
      }
    }
  }

  if (userId) {
    const bufferKey = `${userId}:${route.channelId}`;
    const existing = discordMessageBuffer.get(bufferKey);
    if (existing) {
      clearTimeout(existing.timer);
    }

    const buffered: BufferedMessage = {
      route,
      message,
      fetchImpl,
      roles,
      processedText: text,
    };

    const messages = existing ? [...existing.messages, buffered] : [buffered];
    const timer = setTimeout(() => {
      void flushDiscordBurst(bufferKey);
    }, DISCORD_BURST_DEBOUNCE_MS);

    discordMessageBuffer.set(bufferKey, { messages, timer });
    return "buffered";
  }

  const inboxRes = await fetchImpl(`http://127.0.0.1:${PORT}/api/inbox`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-inbox-secret": INBOX_WEBHOOK_SECRET,
    },
    body: JSON.stringify({
      source: route.source,
      message_id: messageId,
      author: buildAuthorName(author),
      chat: `channel:${route.channelId}`,
      text,
    }),
  });

  if (!inboxRes.ok) {
    const detail = await inboxRes.text().catch(() => "");
    throw new Error(`discord inbox forward failed (${inboxRes.status})${detail ? `: ${detail}` : ""}`);
  }

  return "forwarded";
}

async function checkDraftReactions(params: {
  db: DatabaseSync;
  token: string;
  fetchImpl: typeof fetch;
}): Promise<void> {
  const pendingDrafts = params.db.prepare(`
    SELECT id, platform, discord_message_id, discord_channel_id
    FROM connector_drafts
    WHERE status = 'pending_approval' AND discord_message_id IS NOT NULL AND discord_channel_id IS NOT NULL
  `).all() as Array<{ id: string; platform: string; discord_message_id: string; discord_channel_id: string }>;

  for (const draft of pendingDrafts) {
    try {
      // ✅ = %E2%9C%85, ❌ = %E2%9D%8C
      // Check for approval reaction
      const approveRes = await params.fetchImpl(
        `https://discord.com/api/v10/channels/${draft.discord_channel_id}/messages/${draft.discord_message_id}/reactions/%E2%9C%85/@me`,
        { headers: { Authorization: `Bot ${params.token}` } }
      );
      if (approveRes.ok && approveRes.status !== 404) {
        await params.fetchImpl(`http://127.0.0.1:${PORT}/api/connectors/drafts/${draft.id}/approve`, {
          method: 'POST',
          headers: { 'x-inbox-secret': INBOX_WEBHOOK_SECRET }
        });
        continue;
      }

      // Check for rejection reaction
      const rejectRes = await params.fetchImpl(
        `https://discord.com/api/v10/channels/${draft.discord_channel_id}/messages/${draft.discord_message_id}/reactions/%E2%9D%8C/@me`,
        { headers: { Authorization: `Bot ${params.token}` } }
      );
      if (rejectRes.ok && rejectRes.status !== 404) {
        await params.fetchImpl(`http://127.0.0.1:${PORT}/api/connectors/drafts/${draft.id}/reject`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-inbox-secret': INBOX_WEBHOOK_SECRET },
          body: JSON.stringify({ reason: 'Rejected via Discord reaction' })
        });
      }
    } catch (err) {
      // Quietly skip on error to not block the receiver
    }
  }
}

export async function pollDiscordReceiverOnce(options: StartDiscordReceiverOptions): Promise<void> {
  const { db, fetchImpl = fetch } = options;
  const config = resolveDiscordConfig(db);
  const status = getDiscordReceiverStatus();

  if (!config.receiveEnabled || !config.hasToken) {
    status.enabled = false;
    return;
  }

  status.enabled = true;
  const persistedCursors = readCursorMap(db);
  const inMemoryCursors = runtimeCursorByStatus.get(status) ?? new Map<string, string>();
  runtimeCursorByStatus.set(status, inMemoryCursors);

  let changed = false;
  let highestMessageId = status.lastMessageId;
  let forwardedAny = false;
  let hasError = false;

  try {
    for (const route of config.routes) {
      const persistedCursor = normalizeText(persistedCursors[route.routeKey]);
      const memoryCursor = normalizeText(inMemoryCursors.get(route.routeKey));
      let cursor = persistedCursor || memoryCursor;

      if (!cursor) {
        try {
          const latest = await fetchDiscordMessages({
            token: route.token,
            channelId: route.channelId,
            limit: 1,
            fetchImpl,
          });
          const latestId = normalizeText(latest[0]?.id);
          if (latestId) {
            cursor = latestId;
            persistedCursors[route.routeKey] = latestId;
            inMemoryCursors.set(route.routeKey, latestId);
            highestMessageId = pickMaxSnowflake(highestMessageId, latestId);
            changed = true;
          }
        } catch (err) {
          if (err instanceof DiscordRateLimitError) throw err;
          console.error(
            `[Claw-Empire] discord receiver error on route ${route.channelId}:`,
            err instanceof Error ? err.message : err,
          );
          hasError = true;
        }
        continue;
      }

      try {
        const messages = await fetchDiscordMessages({
          token: route.token,
          channelId: route.channelId,
          after: cursor,
          limit: DISCORD_FETCH_LIMIT,
          fetchImpl,
        });

        if (messages.length === 0) {
          inMemoryCursors.set(route.routeKey, cursor);
          continue;
        }

        const sorted = [...messages].sort((a, b) => compareSnowflake(normalizeText(a.id), normalizeText(b.id)));
        let routeMaxMessageId = cursor;
        let guildRoles: Map<string, string> | undefined;

        for (const message of sorted) {
          const messageId = normalizeText(message.id);
          if (!messageId) continue;

          try {
            if (message.guild_id && (!guildRoles || !guildRolesCache.has(message.guild_id))) {
              guildRoles = await fetchGuildRoles(route.token, message.guild_id, fetchImpl);
            } else if (message.guild_id) {
              guildRoles = guildRolesCache.get(message.guild_id)?.roles;
            }

            const result = await forwardDiscordMessage({ route, message, fetchImpl, roles: guildRoles });
            if (result === "forwarded" || result === "buffered") {
              forwardedAny = true;
            }

            if (compareSnowflake(messageId, routeMaxMessageId) > 0) {
              routeMaxMessageId = messageId;
              persistedCursors[route.routeKey] = messageId;
              inMemoryCursors.set(route.routeKey, messageId);
              changed = true;
            }
            highestMessageId = pickMaxSnowflake(highestMessageId, messageId);
          } catch (err) {
            console.error(
              `[Claw-Empire] discord receiver error on message ${messageId} (route ${route.channelId}):`,
              err instanceof Error ? err.message : err,
            );
            // Advance cursor past the failed message to prevent infinite retry loop
            persistedCursors[route.routeKey] = messageId;
            inMemoryCursors.set(route.routeKey, messageId);
            break;
          }
        }
      } catch (err) {
        if (err instanceof DiscordRateLimitError) throw err;
        console.error(
          `[Claw-Empire] discord receiver fetch error on route ${route.channelId}:`,
          err instanceof Error ? err.message : err,
        );
        hasError = true;
      }
    }

    if (changed) {
      writeCursorMap(db, persistedCursors);
    }

    for (const route of config.routes) {
      try {
        await checkRecentDiscordReactions({
          token: route.token,
          channelId: route.channelId,
          source: route.source,
          fetchImpl,
        });
      } catch (err) {
        if (err instanceof DiscordRateLimitError) throw err;
        console.error(`[Claw-Empire] discord reaction pass error on route ${route.channelId}:`, err);
      }
    }

    // Check for draft approvals/rejections via reactions
    if (config.routes.length > 0) {
        try {
            await checkDraftReactions({
                db,
                token: config.routes[0].token, // Use first available token
                fetchImpl
            });
        } catch (err) {
            console.error(`[Claw-Empire] discord draft reaction check error:`, err);
        }
    }

    status.nextCursorCount = Object.keys(persistedCursors).length;
    status.lastMessageId = highestMessageId;
    if (forwardedAny) {
      status.lastForwardAt = Date.now();
    }

    if (hasError) {
      status.backoffMultiplier = Math.min(status.backoffMultiplier * 1.5, 10);
    } else if (forwardedAny) {
      status.backoffMultiplier = 1;
    } else {
      status.backoffMultiplier = Math.min(status.backoffMultiplier + 0.1, 10);
    }

    status.nextPollDelayMs = Math.round(
      (forwardedAny ? DISCORD_ACTIVE_DELAY_MS : DISCORD_IDLE_DELAY_MS) * status.backoffMultiplier,
    );
    status.lastError = null;
  } catch (err) {
    if (err instanceof DiscordRateLimitError) {
      status.nextPollDelayMs = err.retryAfterMs;
      status.lastError = `rate limited: retry in ${err.retryAfterMs}ms`;
    } else {
      status.lastError = err instanceof Error ? err.message : String(err);
    }
  } finally {
    status.lastPollAt = Date.now();
  }
}

export function startDiscordReceiver(options: StartDiscordReceiverOptions): ReceiverHandle {
  const status = initialStatus();
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  async function poll() {
    if (stopped) return;
    await pollDiscordReceiverOnce(options);
    if (stopped) return;
    timer = setTimeout(poll, status.nextPollDelayMs);
  }

  void poll();

  receiverHandle = {
    stop: () => {
      stopped = true;
      if (timer) clearTimeout(timer);

      // Immediate flush of all pending bursts on stop
      for (const bufferKey of discordMessageBuffer.keys()) {
        void flushDiscordBurst(bufferKey);
      }
    },
    getStatus: () => {
      return cloneStatus(status);
    },
  };

  return receiverHandle;
}

export function getDiscordReceiverStatus(): DiscordReceiverStatus {
  if (!receiverHandle) {
    return initialStatus();
  }
  return receiverHandle.getStatus();
}

