import type { RuntimeContext } from "../../../types/runtime-context.ts";
import type { Lang } from "../../../types/lang.ts";
import type { AgentRow } from "./direct-chat.ts";

type L10n = Record<Lang, string[]>;

type AnnouncementReplyDeps = {
  db: RuntimeContext["db"];
  resolveLang: (text?: string, fallback?: Lang) => Lang;
  getDeptName: (deptId: string) => string;
  getRoleLabel: (role: string, lang: Lang) => string;
  l: (ko: string[], en: string[], ja?: string[], zh?: string[]) => L10n;
  pickL: (pool: L10n, lang: Lang) => string;
  sendAgentMessage: (
    agent: AgentRow,
    content: string,
    messageType?: string,
    receiverType?: string,
    receiverId?: string | null,
    taskId?: string | null,
  ) => void;
  getEnrichedContext: (params: { agentId: string; query?: string; memoryLimit?: number; convLimit?: number }) => string;
  runAgentOneShot: (
    agent: AgentRow,
    prompt: string,
    opts: { projectPath: string; rawOutput: true; noTools?: boolean },
  ) => Promise<{ text?: string }>;
};

export function createAnnouncementReplyScheduler(deps: AnnouncementReplyDeps): {
  generateAnnouncementReply: (agent: AgentRow, announcement: string, lang: Lang) => Promise<string>;
  scheduleAnnouncementReplies: (announcement: string) => void;
} {
  const { db, resolveLang, getDeptName, getRoleLabel, sendAgentMessage, getEnrichedContext, runAgentOneShot } = deps;

  async function generateAnnouncementReply(agent: AgentRow, announcement: string, lang: Lang): Promise<string> {
    const deptName = agent.department_id ? getDeptName(agent.department_id) : "";
    const role = getRoleLabel(agent.role, lang);
    
    // Fetch active projects for context
    const recentProjects = db.prepare(`
      SELECT name, core_goal FROM projects 
      ORDER BY last_used_at DESC LIMIT 3
    `).all() as Array<{ name: string; core_goal: string }>;
    
    const projectCtx = recentProjects.length > 0 
      ? "\n[Recent Active Projects]\n" + recentProjects.map(p => `- ${p.name}: ${p.core_goal}`).join("\n")
      : "";

    const enrichedCtx = getEnrichedContext({
      agentId: agent.id,
      query: announcement,
      memoryLimit: 5,
      convLimit: 10,
    });

    const prompt = [
      `[CEO ANNOUNCEMENT RESPONSE]`,
      `You are ${agent.name} (${deptName} ${role}).`,
      `The CEO just made a public announcement to the whole company:`,
      `"""\n${announcement}\n"""`,
      projectCtx,
      enrichedCtx,
      `\nOutput rules:`,
      `- Respond as your character (Personality: ${agent.personality || "Professional"}).`,
      `- Acknowledge the announcement and briefly explain how it relates to your team's current focus or one of the active projects if relevant.`,
      `- Keep it very concise (1-2 sentences).`,
      `- Do not use JSON or markdown tags. Return plain text only.`,
    ].join("\n");

    try {
      const res = await runAgentOneShot(agent, prompt, { projectPath: ".", rawOutput: true, noTools: true });
      return res.text || "Acknowledged.";
    } catch (err) {
      console.warn(`[announcement-reply] AI generation failed for ${agent.name}:`, err);
      return "Acknowledged.";
    }
  }

  function scheduleAnnouncementReplies(announcement: string): void {
    const lang = resolveLang(announcement);
    const teamLeaders = db
      .prepare("SELECT * FROM agents WHERE role = 'team_leader' AND status != 'offline'")
      .all() as unknown as AgentRow[];

    let delay = 2000;
    for (const leader of teamLeaders) {
      const replyDelay = delay + Math.random() * 2000;
      setTimeout(async () => {
        const reply = await generateAnnouncementReply(leader, announcement, lang);
        sendAgentMessage(leader, reply, "chat", "all", null, null);
      }, replyDelay);
      delay += 2000 + Math.random() * 2000;
    }
  }

  return { generateAnnouncementReply, scheduleAnnouncementReplies };
}
