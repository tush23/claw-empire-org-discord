import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  sendMessengerMessage,
  sendMessengerSessionMessage,
  sendMessengerSessionTyping,
  sendMessengerTyping,
  sendMessengerReaction,
  sendMessengerSessionReaction,
  type MessengerChannel,
} from "../../../gateway/client.ts";
import { isMessengerChannel } from "../../../messenger/channels.ts";
import type { Lang } from "../../../types/lang.ts";
import type { DelegationOptions } from "./project-resolution.ts";
import { normalizeAgentReply, shouldPreserveStructuredFallback } from "./direct-chat-intent-utils.ts";
import type { AgentRow, DirectChatDeps } from "./direct-chat-types.ts";

type DirectReplyRuntimeDeps = Pick<
  DirectChatDeps,
  | "db"
  | "logsDir"
  | "nowMs"
  | "broadcast"
  | "sendAgentMessage"
  | "sendMessengerReaction"
  | "sendMessengerSessionReaction"
  | "resolveProjectPath"
  | "detectProjectPath"
  | "buildDirectReplyPrompt"
  | "chooseSafeReply"
  | "runAgentOneShot"
  | "executeApiProviderAgent"
  | "executeCopilotAgent"
  | "executeAntigravityAgent"
>;

export type DiscordRelayFormatHint =
  | "structured_status"
  | "structured_progress"
  | "structured_report"
  | "structured_task_ack"
  | "compact_chat";

type DiscordRelayContext = {
  messageType?: string;
  scenario?: string;
  formatHint?: DiscordRelayFormatHint;
};

function getMessengerChunkLimit(channel: MessengerChannel): number {
  if (channel === "discord") return 4000;
  if (channel === "telegram") return 3800;
  if (channel === "slack") return 3900;
  if (channel === "whatsapp") return 3900;
  if (channel === "googlechat") return 3900;
  if (channel === "signal") return 3900;
  if (channel === "imessage") return 3900;
  return 35000;
}

function splitMessageByLimit(text: string, limit: number): string[] {
  const source = text.trim();
  if (!source) return [];
  if (source.length <= limit) return [source];

  const chunks: string[] = [];
  let remaining = source;
  while (remaining.length > limit) {
    let cut = remaining.lastIndexOf("\n", limit);

    // Heuristic: avoid splitting in the middle of a code block if possible
    const textBeforeCut = remaining.slice(0, cut);
    const codeBlockCount = (textBeforeCut.match(/```/g) || []).length;
    if (codeBlockCount % 2 !== 0) {
      // We are inside a code block. Try to cut BEFORE the code block start.
      const blockStart = remaining.lastIndexOf("```", cut - 1);
      if (blockStart > Math.floor(limit * 0.2)) {
        cut = blockStart;
      }
    }

    if (cut < Math.floor(limit * 0.4)) {
      cut = remaining.lastIndexOf(" ", limit);
    }
    if (cut < Math.floor(limit * 0.4)) {
      cut = limit;
    }
    const chunk = remaining.slice(0, cut).trim();
    if (chunk) chunks.push(chunk);
    remaining = remaining.slice(cut).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

function localeInstructionForDirect(lang: Lang): string {
  if (lang === "en") return "Respond in English.";
  if (lang === "ja") return "Respond in Japanese.";
  if (lang === "zh") return "Respond in Chinese.";
  return "Respond in Korean.";
}

function hasStructuredDiscordLabels(text: string): boolean {
  return /(^|\n)[A-Z][A-Z0-9 /_-]{1,38}:\s*\S/m.test(text);
}

function splitLeadAndBody(text: string): { lead: string; body: string } {
  const trimmed = text.trim();
  if (!trimmed) return { lead: "", body: "" };
  const doubleNewline = trimmed.indexOf("\n\n");
  if (doubleNewline >= 0) {
    return {
      lead: trimmed.slice(0, doubleNewline).trim(),
      body: trimmed.slice(doubleNewline + 2).trim(),
    };
  }
  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length <= 1) return { lead: trimmed, body: "" };
  return {
    lead: lines[0] ?? "",
    body: lines.slice(1).join("\n"),
  };
}

function classifyDiscordRelayMode(rawContent: string, context: DiscordRelayContext = {}): DiscordRelayFormatHint {
  if (context.formatHint) return context.formatHint;
  if (context.messageType === "report") return "structured_report";
  if (context.messageType === "task_assign" || context.messageType === "status_update") return "structured_task_ack";
  if (shouldPreserveStructuredFallback(rawContent)) return "structured_status";
  if (hasStructuredDiscordLabels(rawContent)) return "structured_status";
  return "compact_chat";
}

function formatStructuredStatusContent(rawContent: string): string {
  if (hasStructuredDiscordLabels(rawContent)) return rawContent.trim();
  const { lead, body } = splitLeadAndBody(rawContent);
  const description = lead || rawContent.trim();
  if (!body) return `STATUS: Update\n\n${description}`;
  return `STATUS: Update\n\n${description}\n${body}`;
}

function formatStructuredTaskAckContent(rawContent: string): string {
  if (hasStructuredDiscordLabels(rawContent)) return rawContent.trim();
  const { lead, body } = splitLeadAndBody(rawContent);
  const description = lead || rawContent.trim();
  const nextStep = body || "Immediate execution in progress.";
  return `STATUS: Task Acknowledged\nNEXT STEP: ${nextStep.replace(/\r?\n+/g, " ").trim()}\n\n${description}`;
}

function formatStructuredReportContent(rawContent: string): string {
  if (hasStructuredDiscordLabels(rawContent)) return rawContent.trim();
  const { lead, body } = splitLeadAndBody(rawContent);
  const description = lead || rawContent.trim();
  const inferredTask = description.match(/'([^']{3,120})'/)?.[1] ?? description.match(/"([^"]{3,120})"/)?.[1] ?? "";
  const reportLines = ["STATUS: Report Update"];
  if (inferredTask) reportLines.push(`TASK: ${inferredTask}`);
  if (body) reportLines.push(`NEXT STEP: Review the latest update details below.`);
  const header = reportLines.join("\n");
  if (!body) return `${header}\n\n${description}`;
  return `${header}\n\n${description}\n${body}`;
}

function formatStructuredProgressContent(rawContent: string): string {
  if (hasStructuredDiscordLabels(rawContent)) return rawContent.trim();
  const lines = rawContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  let lead = "";
  const labeled: string[] = [];
  const recentUpdates: string[] = [];
  let inRecent = false;
  for (const line of lines) {
    const normalized = line.replace(/^-\s*/, "");
    if (
      !lead &&
      !/^(PROJECT|TOTAL|COMPLETION|STATUS|RECENT UPDATES)\s*:/i.test(normalized) &&
      !/^Recent updates:?$/i.test(normalized)
    ) {
      lead = line;
      continue;
    }
    const projectMatch = normalized.match(/^Project:\s*(.+)$/i);
    if (projectMatch) {
      labeled.push(`PROJECT: ${projectMatch[1]}`);
      continue;
    }
    const totalMatch = normalized.match(/^Total:\s*([^/]+?)(?:\s*\/\s*Completion:\s*(.+))?$/i);
    if (totalMatch) {
      labeled.push(`TOTAL: ${totalMatch[1].trim()}`);
      if (totalMatch[2]) labeled.push(`COMPLETION: ${totalMatch[2].trim()}`);
      continue;
    }
    const completionMatch = normalized.match(/^Completion:\s*(.+)$/i);
    if (completionMatch) {
      labeled.push(`COMPLETION: ${completionMatch[1]}`);
      continue;
    }
    const statusMatch = normalized.match(/^Status:\s*(.+)$/i);
    if (statusMatch) {
      labeled.push(`STATUS: ${statusMatch[1]}`);
      continue;
    }
    if (/^Recent updates:?$/i.test(normalized)) {
      inRecent = true;
      continue;
    }
    if (inRecent || /^\d+\.\s/.test(line)) {
      inRecent = true;
      recentUpdates.push(line);
    }
  }
  const parts: string[] = [];
  if (labeled.length > 0) parts.push(labeled.join("\n"));
  if (recentUpdates.length > 0) parts.push(`RECENT UPDATES:\n${recentUpdates.join("\n")}`);
  const structuredBody = parts.join("\n\n").trim();
  if (!structuredBody) return rawContent.trim();
  return lead ? `${lead}\n\n${structuredBody}` : structuredBody;
}

function sanitizeRelayContent(rawContent: string): string {
  const guard = rawContent || "";
  const marker = "[Auto Reply - In Character]";
  const autoIdx = guard.indexOf(marker);
  const trimmed = autoIdx >= 0 ? guard.slice(autoIdx + marker.length).trim() : guard.trim();
  const lines = trimmed.split(/\r?\n/).map((line) => line.trim());
  while (lines.length > 0) {
    const head = lines[0];
    if (!head) {
      lines.shift();
      continue;
    }
    if (/^you are /i.test(head) || /^scenario:/i.test(head) || /^output rules?/i.test(head)) {
      lines.shift();
      continue;
    }
    break;
  }
  return lines.join("\n").trim() || trimmed;
}

export function formatDiscordRelayContent(rawContent: string, context: DiscordRelayContext = {}): string {
  const sanitized = sanitizeRelayContent(rawContent);
  const mode = classifyDiscordRelayMode(sanitized, context);
  if (mode === "structured_progress") return formatStructuredProgressContent(sanitized);
  if (mode === "structured_report") return formatStructuredReportContent(sanitized);
  if (mode === "structured_task_ack") return formatStructuredTaskAckContent(sanitized);
  if (mode === "structured_status") return formatStructuredStatusContent(sanitized);
  return sanitized.trim();
}

export function createDirectReplyRuntime(deps: DirectReplyRuntimeDeps) {
  async function addMessengerReaction(options: DelegationOptions, emoji: string) {
    if (options.messengerSessionKey && options.messengerMessageId) {
      try {
        await deps.sendMessengerSessionReaction(
          options.messengerSessionKey,
          options.messengerMessageId,
          emoji,
        );
      } catch (err) {
        console.warn(`[messenger-reaction] failed to add ${emoji} via session: ${String(err)}`);
      }
      return;
    }

    const channel = options.messengerChannel;
    const targetId = options.messengerTargetId;
    const messageId = options.messengerMessageId;
    if (!channel || !targetId || !messageId || channel !== "discord") return;

    try {
      await deps.sendMessengerReaction({
        channel,
        targetId,
        messageId,
        emoji,
      });
    } catch (err) {
      console.warn(`[messenger-reaction] failed to add ${emoji}: ${String(err)}`);
    }
  }

  async function relayReplyToMessenger(
    options: DelegationOptions,
    agent: AgentRow,
    rawContent: string,
    context: DiscordRelayContext = {},
  ): Promise<{ messageId?: string }> {
    const channel = options.messengerChannel;
    const targetId = (options.messengerTargetId || "").trim();
    const sessionKey = (options.messengerSessionKey || "").trim();
    if (!isMessengerChannel(channel) || !targetId) return {};

    const cleaned = normalizeAgentReply(rawContent);
    if (!cleaned) return {};
    const relayContent =
      channel === "discord" ? formatDiscordRelayContent(cleaned, context) : sanitizeRelayContent(cleaned);
    const meta = {
      sender_name: agent.name,
      sender_avatar: agent.avatar_emoji,
      agent_status: agent.status,
      task_title: options.task_title,
      reply_to_message_id: options.messengerMessageId || undefined,
      discord_thread_key:
        options.discord_thread_key ||
        (channel === "discord" ? sessionKey || `${channel}:${targetId}:${context.messageType || "chat"}` : undefined),
      prefer_threaded_overflow: options.prefer_threaded_overflow ?? channel === "discord",
    };
    let lastId: string | undefined;
    if (channel === "discord") {
      if (sessionKey) {
        const res = await sendMessengerSessionMessage(sessionKey, relayContent, meta);
        lastId = res.messageId;
      } else {
        const res = await sendMessengerMessage({
          channel,
          targetId,
          text: relayContent,
          ...meta,
        });
        lastId = res.messageId;
      }
      console.log(`[messenger-reply] relayed 1 discord payload to ${channel}:${targetId} via ${agent.name}`);
      return { messageId: lastId };
    }

    const chunks = splitMessageByLimit(relayContent, getMessengerChunkLimit(channel));
    for (const chunk of chunks) {
      if (sessionKey) {
        const res = await sendMessengerSessionMessage(sessionKey, chunk, meta);
        lastId = res.messageId;
      } else {
        const res = await sendMessengerMessage({
          channel,
          targetId,
          text: chunk,
          ...meta,
        });
        lastId = res.messageId;
      }
    }
    console.log(`[messenger-reply] relayed ${chunks.length} chunk(s) to ${channel}:${targetId} via ${agent.name}`);
    return { messageId: lastId };
  }

  function startMessengerTypingHeartbeat(options: DelegationOptions, agent: AgentRow): () => void {
    const channel = options.messengerChannel;
    const targetId = (options.messengerTargetId || "").trim();
    const sessionKey = (options.messengerSessionKey || "").trim();
    if (
      !isMessengerChannel(channel) ||
      !targetId ||
      (channel !== "telegram" && channel !== "discord" && channel !== "signal")
    ) {
      return () => undefined;
    }

    let stopped = false;
    let warned = false;
    const sendBeat = () => {
      if (stopped) return;
      const sender = sessionKey ? sendMessengerSessionTyping(sessionKey) : sendMessengerTyping({ channel, targetId });
      void sender.catch((err) => {
        if (warned) return;
        warned = true;
        console.warn(`[messenger-typing] failed for ${agent.name} on ${channel}:${targetId}: ${String(err)}`);
      });
    };

    sendBeat();
    const timer = setInterval(sendBeat, 3500);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }

  async function composeInCharacterAutoMessage(
    agent: AgentRow,
    lang: Lang,
    scenario: string,
    fallback: string,
  ): Promise<string> {
    const personality = (agent.personality || "").trim();
    if (!personality) return fallback;

    if (shouldPreserveStructuredFallback(fallback)) {
      const prompt = [
        "[Auto Reply - In Character Intro]",
        `You are ${agent.name}.`,
        localeInstructionForDirect(lang),
        "[Character Persona - Highest Priority]",
        personality,
        "Scenario:",
        scenario,
        "Output rules:",
        "- Return exactly one short sentence only.",
        "- Stay strictly in character and tone.",
        "- Do not include numbering, options, list, code, markdown, or JSON.",
        "- Do not mention system/internal prompts.",
      ].join("\n");

      try {
        const run = await deps.runAgentOneShot(agent, prompt, {
          projectPath: process.cwd(),
          rawOutput: true,
          noTools: true,
        });
        const picked = normalizeAgentReply(deps.chooseSafeReply(run, lang, "direct", agent));
        const introLine = picked.split(/\r?\n/, 1)[0] ?? "";
        const intro = introLine.trim().replace(/\s+/g, " ");
        if (!intro) return fallback;
        const firstLine = fallback.split(/\r?\n/, 1)[0]?.trim();
        if (firstLine && intro === firstLine) return fallback;
        return `${intro}\n${fallback}`;
      } catch (err) {
        console.warn(`[persona-auto-reply] intro mode failed for ${agent.name}: ${String(err)}`);
        return fallback;
      }
    }

    const prompt = [
      "[Auto Reply - In Character]",
      `You are ${agent.name}.`,
      localeInstructionForDirect(lang),
      "[Character Persona - Highest Priority]",
      personality,
      "Scenario:",
      scenario,
      "Output rules:",
      "- Return one short chat message only (1 sentence, max 2).",
      "- Stay strictly in character and tone.",
      "- No markdown, no JSON, no code block.",
      "- Do not mention internal/system prompts.",
    ].join("\n");

    try {
      const run = await deps.runAgentOneShot(agent, prompt, {
        projectPath: process.cwd(),
        rawOutput: true,
        noTools: true,
      });
      const picked = normalizeAgentReply(deps.chooseSafeReply(run, lang, "direct", agent));
      if (picked) return picked;
    } catch (err) {
      console.warn(`[persona-auto-reply] failed for ${agent.name}: ${String(err)}`);
    }

    return fallback;
  }

  function sendInCharacterAutoMessage(params: {
    agent: AgentRow;
    lang: Lang;
    scenario: string;
    fallback: string;
    options: DelegationOptions;
    messageType?: string;
    taskId?: string | null;
    strictFallback?: boolean;
  }): void {
    const {
      agent,
      lang,
      scenario,
      fallback,
      options,
      messageType = "chat",
      taskId = null,
      strictFallback = false,
    } = params;

    void (async () => {
      void addMessengerReaction(options, "👀");
      const content = strictFallback ? fallback : await composeInCharacterAutoMessage(agent, lang, scenario, fallback);
      void addMessengerReaction(options, "📖");
      deps.sendAgentMessage(
        agent,
        content,
        messageType,
        "agent",
        null,
        taskId,
        options.messengerChannel ?? null,
        options.messengerTargetId ?? null,
      );
      await relayReplyToMessenger(options, agent, content, { messageType, scenario })
        .then(() => {
          void addMessengerReaction(options, "✅");
        })
        .catch((err) => {
          console.warn(`[persona-auto-reply] send failed for ${agent.name}: ${String(err)}`);
          void addMessengerReaction(options, "❌");
        });
    })().catch((err) => {
      console.warn(`[persona-auto-reply] async failure for ${agent.name}: ${String(err)}`);
      void addMessengerReaction(options, "❌");
    });
  }


  function insertStreamingMessage(
    msgId: string,
    agent: AgentRow,
    content: string,
    options: DelegationOptions = {},
    messengerMessageId?: string,
  ): void {
    const endedAt = deps.nowMs();
    deps.db
      .prepare(
        `
          INSERT INTO messages (
            id, sender_type, sender_id, receiver_type, receiver_id,
            content, message_type, task_id, messenger_channel, messenger_target_id, messenger_message_id,
            created_at
          )
          VALUES (?, 'agent', ?, 'agent', NULL, ?, 'chat', NULL, ?, ?, ?, ?)
        `,
      )
      .run(
        msgId,
        agent.id,
        content,
        options.messengerChannel ?? null,
        options.messengerTargetId ?? null,
        messengerMessageId ?? null,
        endedAt,
      );
    deps.broadcast("chat_stream", {
      phase: "end",
      message_id: msgId,
      agent_id: agent.id,
      content,
      created_at: endedAt,
    });
  }

  function runDirectReplyExecution(
    agent: AgentRow,
    ceoMessage: string,
    messageType: string,
    options: DelegationOptions = {},
  ): void {
    // Social Media Connectors: Quick approval bypass
    const approveMatch = ceoMessage.match(/approve\s+draft\s+([a-zA-Z0-9-]+)/i) || 
                         ceoMessage.match(/드래프트\s+([a-zA-Z0-9-]+)\s+승인/i);
    if (approveMatch) {
      const draftId = approveMatch[1];
      void (async () => {
        try {
          const { connectorsApi } = await import('../../../../src/api/connectors.js'); // Wait, this is frontend API. 
          // Use internal logic instead.
          const { createConnector } = await import('../../../connectors/registry.js');
          const { createApprovalFlow } = await import('../../../connectors/approval-flow.js');
          const { createCredentialStore } = await import('../../../connectors/credential-store.js');
          
          const approvalFlow = createApprovalFlow({
            db: deps.db as any,
            broadcast: deps.broadcast,
            sendDiscordApprovalNotification: async () => null,
            publishViaConnector: async (platform, draft) => {
              const connector = await createConnector(platform);
              const encSecret = process.env.OAUTH_ENCRYPTION_SECRET ?? process.env.SESSION_SECRET ?? '';
              const credStore = createCredentialStore(deps.db as any, encSecret);
              const creds = credStore.load(platform);
              if (!creds) throw new Error(`No credentials for ${platform}`);
              await connector.connect(creds);
              if (!connector.publish) throw new Error('Not supported');
              return connector.publish(draft);
            },
            onSheetsLog: () => {}
          });

          await approvalFlow.approve(draftId);
          sendInCharacterAutoMessage({
            agent, lang: 'en', scenario: 'approving draft',
            fallback: `✅ Draft ${draftId} has been approved and is being published!`,
            options, messageType, strictFallback: true
          });
        } catch (err) {
          sendInCharacterAutoMessage({
            agent, lang: 'en', scenario: 'approval failed',
            fallback: `❌ Failed to approve draft ${draftId}: ${String(err)}`,
            options, messageType, strictFallback: true
          });
        }
      })();
      return;
    }

    const delay = 1000 + Math.random() * 2000;
    setTimeout(() => {
      void (async () => {
        void addMessengerReaction(options, "👀");
        const stopTyping = startMessengerTypingHeartbeat(options, agent);
        try {
          const activeTask = agent.current_task_id
            ? (deps.db
                .prepare("SELECT title, description, project_path FROM tasks WHERE id = ?")
                .get(agent.current_task_id) as
                | {
                    title: string;
                    description: string | null;
                    project_path: string | null;
                  }
                | undefined)
            : undefined;
          const detectedPath = deps.detectProjectPath(ceoMessage);
          const projectPath = detectedPath || (activeTask ? deps.resolveProjectPath(activeTask) : process.cwd());

          const built = deps.buildDirectReplyPrompt(
            agent,
            ceoMessage,
            messageType,
            options.projectId || undefined,
            options,
          );
          void addMessengerReaction(options, "📖");

          console.log(
            `[scheduleAgentReply] agent=${agent.name}, cli_provider=${agent.cli_provider}, api_provider_id=${agent.api_provider_id}, api_model=${agent.api_model}`,
          );

          if (agent.cli_provider === "api" && agent.api_provider_id) {
            const msgId = randomUUID();
            deps.broadcast("chat_stream", {
              phase: "start",
              message_id: msgId,
              agent_id: agent.id,
              agent_name: agent.name,
              agent_avatar: agent.avatar_emoji ?? "🤖",
            });

            let fullText = "";
            let apiError = "";
            try {
              const logStream = fs.createWriteStream(path.join(deps.logsDir, `direct-${agent.id}-${Date.now()}.log`), {
                flags: "w",
              });
              const controller = new AbortController();
              const timeout = setTimeout(() => controller.abort(), 180_000);
              try {
                await deps.executeApiProviderAgent(
                  built.prompt,
                  projectPath,
                  logStream,
                  controller.signal,
                  undefined,
                  agent.api_provider_id,
                  agent.api_model ?? null,
                  (text: string) => {
                    fullText += text;
                    logStream.write(text);
                    deps.broadcast("chat_stream", {
                      phase: "delta",
                      message_id: msgId,
                      agent_id: agent.id,
                      text,
                    });
                    return true;
                  },
                );
              } finally {
                clearTimeout(timeout);
                logStream.end();
              }
            } catch (err: any) {
              apiError = err?.message || String(err);
              console.error(`[scheduleAgentReply:API] Error for ${agent.name}:`, apiError);
            }

            const contentOnly = fullText
              .replace(/^\[api:[^\]]*\][^\n]*\n---\n/g, "")
              .replace(/\n---\n\[api:[^\]]*\]\s*Done\.\s*$/g, "")
              .trim();

            let finalReply: string;
            if (contentOnly) {
              finalReply = deps.chooseSafeReply(
                { text: contentOnly.length > 12000 ? contentOnly.slice(0, 12000) : contentOnly },
                built.lang,
                "direct",
                agent,
              );
            } else if (apiError) {
              finalReply = `[API Error] ${apiError}`;
            } else {
              finalReply = deps.chooseSafeReply({ text: "" }, built.lang, "direct", agent);
            }
            finalReply = normalizeAgentReply(finalReply);

            void relayReplyToMessenger(options, agent, finalReply, { messageType })
              .then((res) => {
                insertStreamingMessage(msgId, agent, finalReply, options, res?.messageId);
                void addMessengerReaction(options, "✅");
              })
              .catch((err) => {
                console.warn(`[messenger-reply] failed to relay API reply from ${agent.name}: ${String(err)}`);
                insertStreamingMessage(msgId, agent, finalReply, options);
                void addMessengerReaction(options, "❌");
              });
            return;
          }

          if (agent.cli_provider === "copilot" || agent.cli_provider === "antigravity") {
            const msgId = randomUUID();
            deps.broadcast("chat_stream", {
              phase: "start",
              message_id: msgId,
              agent_id: agent.id,
              agent_name: agent.name,
              agent_avatar: agent.avatar_emoji ?? "🤖",
            });

            let fullText = "";
            let oauthError = "";
            try {
              const logStream = fs.createWriteStream(path.join(deps.logsDir, `direct-${agent.id}-${Date.now()}.log`), {
                flags: "w",
              });
              const controller = new AbortController();
              const timeout = setTimeout(() => controller.abort(), 180_000);
              const streamCb = (text: string) => {
                fullText += text;
                logStream.write(text);
                deps.broadcast("chat_stream", {
                  phase: "delta",
                  message_id: msgId,
                  agent_id: agent.id,
                  text,
                });
                return true;
              };
              try {
                if (agent.cli_provider === "copilot") {
                  await deps.executeCopilotAgent(
                    built.prompt,
                    projectPath,
                    logStream,
                    controller.signal,
                    undefined,
                    agent.oauth_account_id ?? null,
                    streamCb,
                  );
                } else {
                  await deps.executeAntigravityAgent(
                    built.prompt,
                    logStream,
                    controller.signal,
                    undefined,
                    agent.oauth_account_id ?? null,
                    streamCb,
                  );
                }
              } finally {
                clearTimeout(timeout);
                logStream.end();
              }
            } catch (err: any) {
              oauthError = err?.message || String(err);
              console.error(`[scheduleAgentReply:OAuth] Error for ${agent.name}:`, oauthError);
            }

            const contentOnly = fullText
              .replace(/^\[(copilot|antigravity)\][^\n]*\n/gm, "")
              .replace(/---+/g, "")
              .replace(/^\[oauth[^\]]*\][^\n]*/gm, "")
              .trim();

            let finalReply: string;
            if (contentOnly) {
              finalReply = deps.chooseSafeReply(
                { text: contentOnly.length > 12000 ? contentOnly.slice(0, 12000) : contentOnly },
                built.lang,
                "direct",
                agent,
              );
            } else if (oauthError) {
              finalReply = `[OAuth Error] ${oauthError}`;
            } else {
              finalReply = deps.chooseSafeReply({ text: "" }, built.lang, "direct", agent);
            }
            finalReply = normalizeAgentReply(finalReply);

            void relayReplyToMessenger(options, agent, finalReply, { messageType })
              .then((res) => {
                insertStreamingMessage(msgId, agent, finalReply, options, res?.messageId);
                void addMessengerReaction(options, "✅");
              })
              .catch((err) => {
                console.warn(`[messenger-reply] failed to relay OAuth reply from ${agent.name}: ${String(err)}`);
                insertStreamingMessage(msgId, agent, finalReply, options);
                void addMessengerReaction(options, "❌");
              });
            return;
          }

          const run = await deps.runAgentOneShot(agent, built.prompt, { projectPath, rawOutput: true });
          const reply = normalizeAgentReply(deps.chooseSafeReply(run, built.lang, "direct", agent));
          void relayReplyToMessenger(options, agent, reply, { messageType })
            .then((res) => {
              deps.sendAgentMessage(
                agent,
                reply,
                messageType,
                "agent",
                null,
                null,
                options.messengerChannel ?? null,
                options.messengerTargetId ?? null
                );
              void addMessengerReaction(options, "✅");
            })
            .catch((err) => {
              console.warn(`[messenger-reply] failed to relay direct reply from ${agent.name}: ${String(err)}`);
              deps.sendAgentMessage(
                agent,
                reply,
                messageType,
                "agent",
                null,
                null,
                options.messengerChannel ?? null,
                options.messengerTargetId ?? null,
              );
              void addMessengerReaction(options, "❌");
            });
        } catch (err) {
          console.warn(`[scheduleAgentReply] async generation failed for ${agent.name}: ${String(err)}`);
          void addMessengerReaction(options, "❌");
        } finally {
          stopTyping();
        }
      })();
    }, delay);
  }

  return {
    relayReplyToMessenger,
    startMessengerTypingHeartbeat,
    composeInCharacterAutoMessage,
    sendInCharacterAutoMessage,
    runDirectReplyExecution,
  };
}
