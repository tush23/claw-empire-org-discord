import type { DatabaseSync } from "node:sqlite";

type PromptSkillProvider = "claude" | "codex" | "gemini" | "opencode" | "copilot" | "antigravity" | "api";
type PromptSkillRow = {
  repo: string;
  skill_id: string;
  skill_label: string;
  learned_at: number;
};

const SKILL_PROMPT_FETCH_LIMIT = 8;
const SKILL_PROMPT_INLINE_LIMIT = 4;

function isPromptSkillProvider(provider: string): provider is PromptSkillProvider {
  return (
    provider === "claude" ||
    provider === "codex" ||
    provider === "gemini" ||
    provider === "opencode" ||
    provider === "copilot" ||
    provider === "antigravity" ||
    provider === "api"
  );
}

function getPromptSkillProviderDisplayName(provider: string): string {
  if (provider === "claude") return "Claude Code";
  if (provider === "codex") return "Codex";
  if (provider === "gemini") return "Gemini";
  if (provider === "opencode") return "OpenCode";
  if (provider === "copilot") return "GitHub Copilot";
  if (provider === "antigravity") return "Antigravity";
  if (provider === "api") return "API Provider";
  return provider || "unknown";
}

function clipPromptSkillLabel(label: string, maxLength = 56): string {
  const normalized = label.replace(/\s+/g, " ").trim();
  if (!normalized) return "";
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

function formatPromptSkillTag(repo: string, skillId: string, skillLabel: string): string {
  const fallback = skillId ? `${repo}#${skillId}` : repo;
  const source = skillLabel || fallback;
  const clipped = clipPromptSkillLabel(source);
  return clipped ? `[${clipped}]` : "";
}

function dedupePromptSkills(rows: PromptSkillRow[]): PromptSkillRow[] {
  const out: PromptSkillRow[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const repo = String(row.repo || "")
      .trim()
      .toLowerCase();
    const skillId = String(row.skill_id || "")
      .trim()
      .toLowerCase();
    if (!repo) continue;
    const key = `${repo}::${skillId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

function formatPromptSkillTagLine(rows: PromptSkillRow[]): string {
  const tags = dedupePromptSkills(rows)
    .map((row) => formatPromptSkillTag(row.repo, row.skill_id, row.skill_label))
    .filter(Boolean);
  if (tags.length === 0) return "[none]";
  const inlineCount = Math.min(tags.length, SKILL_PROMPT_INLINE_LIMIT);
  const inline = tags.slice(0, inlineCount).join("");
  const overflow = tags.length - inlineCount;
  return overflow > 0 ? `${inline}[+${overflow} more]` : inline;
}

function queryPromptSkillsByProvider(db: DatabaseSync, provider: PromptSkillProvider, limit: number): PromptSkillRow[] {
  return db
    .prepare(
      `
    SELECT
      repo,
      skill_id,
      skill_label,
      MAX(COALESCE(run_completed_at, updated_at, created_at)) AS learned_at
    FROM skill_learning_history
    WHERE status = 'succeeded' AND provider = ?
    GROUP BY repo, skill_id, skill_label
    ORDER BY learned_at DESC
    LIMIT ?
  `,
    )
    .all(provider, limit) as PromptSkillRow[];
}

function queryPromptSkillsGlobal(db: DatabaseSync, limit: number): PromptSkillRow[] {
  return db
    .prepare(
      `
    SELECT
      repo,
      skill_id,
      skill_label,
      MAX(COALESCE(run_completed_at, updated_at, created_at)) AS learned_at
    FROM skill_learning_history
    WHERE status = 'succeeded'
    GROUP BY repo, skill_id, skill_label
    ORDER BY learned_at DESC
    LIMIT ?
  `,
    )
    .all(limit) as PromptSkillRow[];
}

function buildSkillRuntimePolicyLines(providerScoped: boolean): string[] {
  return [
    providerScoped
      ? "[Skills Rule] Prioritize provider-matched learned skills from Skills Library DB first."
      : "[Skills Rule] Prioritize learned skills from Skills Library DB first.",
    "[Skills Rule] Also use globally installed skills available in this user's environment (setup may differ by machine).",
    "[MCP Rule] Use available MCP servers/tools for context discovery and verification when supported by this runtime.",
    "[Skills Rule] If overlaps exist, prefer learned skills first, then global/runtime skills.",
  ];
}

const PROFICIENCY_GUIDANCE: Record<number, string> = {
  1: "still learning — ask for clarification when unsure",
  2: "building familiarity — follow examples closely",
  3: "proficient — apply best practices proactively",
  4: "advanced — lead with confidence",
  5: "expert — lead and mentor others",
};

function buildAgentSkillProficiencyBlock(db: DatabaseSync, agentId: string): string {
  try {
    const rows = db
      .prepare(
        `SELECT skill_label, proficiency_level
         FROM agent_skills
         WHERE agent_id = ?
         ORDER BY proficiency_level DESC, last_used_at DESC
         LIMIT 20`,
      )
      .all(agentId) as Array<{ skill_label: string; proficiency_level: number }>;
    if (!rows || rows.length === 0) return "";

    // Group by proficiency tier: expert(5), advanced(4), proficient(3), learning(1-2)
    const groups: Record<string, string[]> = { expert: [], advanced: [], proficient: [], learning: [] };
    for (const row of rows) {
      const level = row.proficiency_level ?? 1;
      const label = clipPromptSkillLabel(row.skill_label, 40);
      if (!label) continue;
      if (level >= 5) groups.expert.push(label);
      else if (level >= 4) groups.advanced.push(label);
      else if (level >= 3) groups.proficient.push(label);
      else groups.learning.push(label);
    }

    const parts: string[] = [];
    if (groups.expert.length) parts.push(`Expert(5): ${groups.expert.join(", ")}`);
    if (groups.advanced.length) parts.push(`Advanced(4): ${groups.advanced.join(", ")}`);
    if (groups.proficient.length) parts.push(`Proficient(3): ${groups.proficient.join(", ")}`);
    if (groups.learning.length) parts.push(`Learning(1-2): ${groups.learning.join(", ")}`);
    if (parts.length === 0) return "";

    // Determine top proficiency level for overall guidance
    const topLevel = (rows[0]?.proficiency_level ?? 1) as number;
    const guidance = PROFICIENCY_GUIDANCE[Math.min(Math.max(topLevel, 1), 5)] ?? PROFICIENCY_GUIDANCE[3];

    return [
      `[Agent Skill Proficiency] ${guidance}`,
      parts.join(" | "),
    ].join("\n");
  } catch {
    return "";
  }
}

export function createPromptSkillsHelper(db: DatabaseSync): {
  buildAvailableSkillsPromptBlock: (provider: string, agentId?: string) => string;
} {
  function buildAvailableSkillsPromptBlock(provider: string, agentId?: string): string {
    const providerDisplay = getPromptSkillProviderDisplayName(provider);
    try {
      const providerKey = isPromptSkillProvider(provider) ? provider : null;
      const providerLearnedSkills = providerKey
        ? queryPromptSkillsByProvider(db, providerKey, SKILL_PROMPT_FETCH_LIMIT)
        : [];
      const globalLearnedSkills = queryPromptSkillsGlobal(db, SKILL_PROMPT_FETCH_LIMIT);

      const proficiencyBlock = agentId ? buildAgentSkillProficiencyBlock(db, agentId) : "";

      if (providerLearnedSkills.length > 0) {
        return [
          `[Available Skills][provider=${providerDisplay}][source=skills-library-db][scope=provider]${formatPromptSkillTagLine(providerLearnedSkills)}`,
          `[Available Skills][provider=${providerDisplay}][source=skills-library-db][scope=global]${formatPromptSkillTagLine(globalLearnedSkills)}`,
          ...buildSkillRuntimePolicyLines(true),
          proficiencyBlock,
        ].filter(Boolean).join("\n");
      }

      if (globalLearnedSkills.length > 0) {
        return [
          `[Available Skills][provider=${providerDisplay}][source=skills-library-db][scope=global]${formatPromptSkillTagLine(globalLearnedSkills)}`,
          ...buildSkillRuntimePolicyLines(false),
          proficiencyBlock,
        ].filter(Boolean).join("\n");
      }

      return [
        `[Available Skills][provider=${providerDisplay}][source=skills-library-db][scope=global][empty]${formatPromptSkillTagLine([])}`,
        "[Skills Rule] No learned skills recorded in DB yet.",
        ...buildSkillRuntimePolicyLines(false),
        proficiencyBlock,
      ].filter(Boolean).join("\n");
    } catch {
      return [
        `[Available Skills][provider=${providerDisplay}][source=skills-library-db][fallback=unavailable]${formatPromptSkillTagLine([])}`,
        "[Skills Rule] Skills history lookup failed.",
        ...buildSkillRuntimePolicyLines(false),
      ].join("\n");
    }
  }

  return { buildAvailableSkillsPromptBlock };
}
