import type { DelegationOptions } from "./project-resolution.ts";

type DbLike = {
  prepare: (sql: string) => {
    get: (...args: any[]) => unknown;
    run: (...args: any[]) => unknown;
  };
};

export type ActiveProjectBinding = {
  projectId: string | null;
  projectPath: string | null;
  projectContext: string | null;
};

export type ResolvedActiveProjectContext = ActiveProjectBinding & {
  source: "options" | "text" | "active_context" | "current_task" | "session_route" | "agent_recent";
  contextReplaced?: boolean;
};

type ActiveProjectRow = {
  project_id?: unknown;
  project_path?: unknown;
  project_context?: unknown;
};

function normalizeTextField(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeMessengerChannel(value: unknown): string | null {
  const normalized = normalizeTextField(value)?.toLowerCase() ?? null;
  return normalized || null;
}

export function normalizeMessengerTargetId(channelLike: unknown, targetLike: unknown): string | null {
  const channel = normalizeMessengerChannel(channelLike);
  const rawTarget = normalizeTextField(targetLike);
  if (!channel || !rawTarget) return null;

  let target = rawTarget;
  const lower = target.toLowerCase();
  const prefixes = new Set<string>([`${channel}:`, "channel:", "chat:"]);
  if (channel === "discord") {
    prefixes.add("discord:");
    prefixes.add("thread:");
  }
  if (channel === "googlechat") {
    prefixes.add("googlechat:");
    prefixes.add("google_chat:");
    prefixes.add("google-chat:");
    prefixes.add("gchat:");
    prefixes.add("space:");
  }
  if (channel === "imessage") {
    prefixes.add("imessage:");
    prefixes.add("i_message:");
    prefixes.add("i-message:");
  }

  for (const prefix of prefixes) {
    if (lower.startsWith(prefix)) {
      target = target.slice(prefix.length).trim();
      break;
    }
  }

  return target || null;
}

export function normalizeMessengerSessionKey(sessionKeyLike: unknown): string | null {
  const sessionKey = normalizeTextField(sessionKeyLike);
  if (!sessionKey) return null;
  const [rawChannel, ...rest] = sessionKey.split(":");
  const channel = normalizeMessengerChannel(rawChannel);
  const sessionId = rest.join(":").trim();
  if (!channel || !sessionId) return null;
  return `${channel}:${sessionId}`;
}

export function buildMessengerContextCandidates(options: DelegationOptions = {}): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();
  const push = (value: string | null) => {
    if (!value || seen.has(value)) return;
    seen.add(value);
    candidates.push(value);
  };

  const normalizedSessionKey = normalizeMessengerSessionKey(options.messengerSessionKey);
  const rawSessionKey = normalizeTextField(options.messengerSessionKey);
  push(normalizedSessionKey);
  if (rawSessionKey && rawSessionKey !== normalizedSessionKey) push(rawSessionKey);

  const channel = normalizeMessengerChannel(options.messengerChannel);
  const rawTarget = normalizeTextField(options.messengerTargetId);
  const normalizedTarget = normalizeMessengerTargetId(channel, rawTarget);
  if (channel && normalizedTarget) push(`${channel}:${normalizedTarget}`);
  if (channel && rawTarget && rawTarget !== normalizedTarget) push(`${channel}:${rawTarget}`);

  return candidates;
}

export function buildMessengerContextKey(options: DelegationOptions = {}): string | null {
  return buildMessengerContextCandidates(options)[0] ?? null;
}

export function loadActiveProjectContext(db: DbLike, options: DelegationOptions = {}): ActiveProjectBinding | null {
  for (const contextKey of buildMessengerContextCandidates(options)) {
    const row = db
      .prepare(
        `
          SELECT project_id, project_path, project_context
          FROM messenger_active_project_context
          WHERE context_key = ?
          LIMIT 1
        `,
      )
      .get(contextKey) as ActiveProjectRow | undefined;
    const projectId = normalizeTextField(row?.project_id);
    const projectPath = normalizeTextField(row?.project_path);
    const projectContext = normalizeTextField(row?.project_context);
    if (!projectId && !projectPath) continue;
    return {
      projectId,
      projectPath,
      projectContext,
    };
  }
  return null;
}

export function saveActiveProjectContext(
  db: DbLike,
  options: DelegationOptions = {},
  binding: ActiveProjectBinding,
  nowMs: () => number,
): { contextKey: string | null; replaced: boolean } {
  const contextKey = buildMessengerContextKey(options);
  const projectId = normalizeTextField(binding.projectId);
  const projectPath = normalizeTextField(binding.projectPath);
  const projectContext = normalizeTextField(binding.projectContext);
  if (!contextKey || (!projectId && !projectPath)) {
    return { contextKey, replaced: false };
  }

  const existing = loadActiveProjectContext(db, options);
  const replaced =
    Boolean(existing) &&
    (normalizeTextField(existing?.projectId) !== projectId || normalizeTextField(existing?.projectPath) !== projectPath);

  for (const aliasKey of buildMessengerContextCandidates(options)) {
    if (aliasKey === contextKey) continue;
    db.prepare("DELETE FROM messenger_active_project_context WHERE context_key = ?").run(aliasKey);
  }

  db.prepare(
    `
      INSERT INTO messenger_active_project_context
        (context_key, channel, target_id, session_key, project_id, project_path, project_context, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(context_key) DO UPDATE SET
        channel = excluded.channel,
        target_id = excluded.target_id,
        session_key = excluded.session_key,
        project_id = excluded.project_id,
        project_path = excluded.project_path,
        project_context = excluded.project_context,
        updated_at = excluded.updated_at
    `,
  ).run(
    contextKey,
    normalizeMessengerChannel(options.messengerChannel),
    normalizeMessengerTargetId(options.messengerChannel, options.messengerTargetId),
    normalizeMessengerSessionKey(options.messengerSessionKey),
    projectId,
    projectPath,
    projectContext,
    nowMs(),
  );

  return { contextKey, replaced };
}

export function clearActiveProjectContext(db: DbLike, options: DelegationOptions = {}): { contextKey: string | null } {
  const contextKey = buildMessengerContextKey(options);
  for (const aliasKey of buildMessengerContextCandidates(options)) {
    db.prepare("DELETE FROM messenger_active_project_context WHERE context_key = ?").run(aliasKey);
  }
  return { contextKey };
}

export function mergeDelegationOptionsWithProject(
  options: DelegationOptions = {},
  binding: ActiveProjectBinding | null,
): DelegationOptions {
  if (!binding) return options;
  return {
    ...options,
    projectId: normalizeTextField(options.projectId) ?? normalizeTextField(binding.projectId),
    projectPath: normalizeTextField(options.projectPath) ?? normalizeTextField(binding.projectPath),
    projectContext: normalizeTextField(options.projectContext) ?? normalizeTextField(binding.projectContext),
  };
}
