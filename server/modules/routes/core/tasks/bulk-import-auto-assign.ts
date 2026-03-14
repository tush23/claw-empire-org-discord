/**
 * Auto-assignment scoring for bulk task import.
 *
 * Scores agents by matching task title+description keywords against:
 *   1. Department keyword heuristics (department_raw from CSV)
 *   2. Agent personality text
 *   3. Agent skill labels
 *   4. Role preference (team_leader > senior > junior > intern for complex tasks)
 *   5. Idle status preference
 *
 * Returns the best-matching department_id and agent_id with a confidence score.
 */

import type { DatabaseSync } from "node:sqlite";

type DbLike = Pick<DatabaseSync, "prepare">;

export interface AutoAssignInput {
  title: string;
  description: string | null;
  /** Raw department string from CSV (may be slug, name, or partial match) */
  department_raw: string | null;
  /** Raw assignee string from CSV (may be agent name or partial match) */
  assignee_raw: string | null;
  workflow_pack_key?: string | null;
}

export interface AutoAssignResult {
  department_id: string | null;
  agent_id: string | null;
  confidence: number;
  match_reason: string;
}

interface DeptRow {
  id: string;
  name: string;
}

interface AgentRow {
  id: string;
  name: string;
  department_id: string | null;
  role: string;
  status: string;
  personality: string | null;
}

interface SkillRow {
  agent_id: string;
  skill_label: string;
}

// Department keyword heuristics (slug → keywords that suggest this dept)
const DEPT_KEYWORDS: Record<string, string[]> = {
  dev: ["code", "develop", "implement", "build", "api", "backend", "frontend", "bug", "fix", "feature", "refactor", "deploy", "service", "database", "migration", "typescript", "javascript", "react", "node"],
  engineering: ["code", "develop", "implement", "build", "api", "backend", "frontend", "bug", "fix", "feature"],
  design: ["design", "ui", "ux", "figma", "prototype", "wireframe", "mockup", "visual", "layout", "css", "style", "theme", "color", "icon", "logo", "brand", "interface"],
  qa: ["test", "testing", "qa", "quality", "bug", "verify", "validate", "e2e", "unit", "integration", "regression", "coverage", "check"],
  planning: ["plan", "roadmap", "strategy", "requirement", "spec", "prd", "analysis", "research", "define", "scope", "priority", "milestone", "backlog"],
  data: ["data", "analytics", "metric", "dashboard", "report", "chart", "graph", "insight", "etl", "pipeline", "ml", "model", "dataset"],
  "data-ai": ["data", "analytics", "metric", "ml", "ai", "model", "predict", "train", "inference", "llm", "nlp", "insight"],
  operations: ["ops", "deploy", "infra", "devops", "ci", "cd", "pipeline", "monitoring", "alert", "incident", "scale", "server", "cloud", "docker", "kubernetes"],
  devsecops: ["security", "audit", "vulnerability", "auth", "oauth", "token", "encrypt", "permission", "access", "firewall", "scan"],
  ceo: ["strategic", "executive", "vision", "board", "investor", "okr", "company", "leadership"],
  growth: ["growth", "marketing", "seo", "campaign", "content", "user", "acquisition", "retention", "funnel", "conversion"],
  product: ["product", "feature", "requirement", "user story", "roadmap", "launch", "release", "feedback", "customer"],
};

const ROLE_SCORE: Record<string, number> = {
  team_leader: 4,
  senior: 3,
  junior: 2,
  intern: 1,
};

function tokenize(text: string): string[] {
  return text.toLowerCase().replace(/[^\w\s]/g, " ").split(/\s+/).filter((t) => t.length > 2);
}

function overlap(tokens: string[], keywords: string[]): number {
  if (keywords.length === 0) return 0;
  let hits = 0;
  for (const kw of keywords) {
    if (tokens.some((t) => t.includes(kw) || kw.includes(t))) hits++;
  }
  return hits / keywords.length;
}

/**
 * Resolves the best department_id for a task, given all departments.
 * Priority order:
 *   1. Exact match on department_raw (id or name)
 *   2. Partial match on department_raw
 *   3. Keyword match on task title + description
 */
function resolveDepartment(
  db: DbLike,
  departmentRaw: string | null,
  taskTokens: string[],
  workflowPackKey: string | null | undefined,
): { department_id: string | null; dept_confidence: number } {
  const packKey = workflowPackKey ?? "development";

  // Fetch departments (office pack or base)
  const depts = db
    .prepare(
      `
      SELECT id, name FROM departments
      UNION ALL
      SELECT department_id AS id, name FROM office_pack_departments WHERE workflow_pack_key = ?
    `,
    )
    .all(packKey) as unknown as DeptRow[];

  if (depts.length === 0) return { department_id: null, dept_confidence: 0 };

  if (departmentRaw) {
    const raw = departmentRaw.toLowerCase().trim();
    // 1. Exact id match
    const exact = depts.find((d) => d.id.toLowerCase() === raw);
    if (exact) return { department_id: exact.id, dept_confidence: 1.0 };
    // 2. Exact name match
    const byName = depts.find((d) => d.name.toLowerCase() === raw);
    if (byName) return { department_id: byName.id, dept_confidence: 1.0 };
    // 3. Partial match
    const partial = depts.find(
      (d) => d.id.toLowerCase().includes(raw) || d.name.toLowerCase().includes(raw) || raw.includes(d.id.toLowerCase()),
    );
    if (partial) return { department_id: partial.id, dept_confidence: 0.8 };
  }

  // 4. Keyword scoring on task text
  let bestId: string | null = null;
  let bestScore = 0;
  for (const dept of depts) {
    const keywords = DEPT_KEYWORDS[dept.id.toLowerCase()] ?? DEPT_KEYWORDS[dept.name.toLowerCase()] ?? [];
    const score = overlap(taskTokens, keywords);
    if (score > bestScore) {
      bestScore = score;
      bestId = dept.id;
    }
  }
  if (bestId && bestScore > 0.05) {
    return { department_id: bestId, dept_confidence: Math.min(0.7, bestScore) };
  }

  return { department_id: null, dept_confidence: 0 };
}

/**
 * Main auto-assign function. Returns best department + agent for a task.
 */
export function autoAssignTask(db: DbLike, input: AutoAssignInput): AutoAssignResult {
  const taskTokens = tokenize(`${input.title} ${input.description ?? ""}`);

  const { department_id, dept_confidence } = resolveDepartment(
    db,
    input.department_raw,
    taskTokens,
    input.workflow_pack_key,
  );

  // Fetch candidate agents
  const agentQuery = department_id
    ? "SELECT id, name, department_id, role, status, personality FROM agents WHERE department_id = ? AND status != 'offline' ORDER BY status ASC, role DESC"
    : "SELECT id, name, department_id, role, status, personality FROM agents WHERE status != 'offline' ORDER BY status ASC, role DESC";

  const agents = department_id
    ? (db.prepare(agentQuery).all(department_id) as unknown as AgentRow[])
    : (db.prepare(agentQuery).all() as unknown as AgentRow[]);

  if (agents.length === 0) {
    return {
      department_id,
      agent_id: null,
      confidence: dept_confidence * 0.5,
      match_reason: department_id ? `dept:${department_id} (no available agents)` : "no agents available",
    };
  }

  // Resolve assignee_raw hint
  if (input.assignee_raw) {
    const hint = input.assignee_raw.toLowerCase();
    // Match by name prefix or email prefix (email = agent name slug)
    const direct = agents.find(
      (a) =>
        a.name.toLowerCase() === hint ||
        a.name.toLowerCase().startsWith(hint) ||
        hint.startsWith(a.name.toLowerCase()),
    );
    if (direct) {
      return {
        department_id: direct.department_id ?? department_id,
        agent_id: direct.id,
        confidence: 0.95,
        match_reason: `csv_assignee:${direct.name}`,
      };
    }
  }

  // Fetch skill labels for agents
  const agentIds = agents.map((a) => a.id);
  const placeholders = agentIds.map(() => "?").join(",");
  const skills =
    agentIds.length > 0
      ? (db
          .prepare(`SELECT agent_id, skill_label FROM agent_skills WHERE agent_id IN (${placeholders})`)
          .all(...agentIds) as unknown as SkillRow[])
      : [];

  const skillsByAgent = new Map<string, string[]>();
  for (const s of skills) {
    if (!skillsByAgent.has(s.agent_id)) skillsByAgent.set(s.agent_id, []);
    skillsByAgent.get(s.agent_id)!.push(s.skill_label.toLowerCase());
  }

  // Score each agent
  let bestAgent: AgentRow | null = null;
  let bestScore = -1;
  let bestReason = "";

  for (const agent of agents) {
    let score = 0;
    const reasons: string[] = [];

    // Personality keyword match
    if (agent.personality) {
      const persTokens = tokenize(agent.personality);
      const persScore = overlap(taskTokens, persTokens);
      if (persScore > 0) {
        score += persScore * 2;
        reasons.push(`personality:${(persScore * 100).toFixed(0)}%`);
      }
    }

    // Skill label match
    const agentSkills = skillsByAgent.get(agent.id) ?? [];
    if (agentSkills.length > 0) {
      const skillScore = overlap(taskTokens, agentSkills);
      if (skillScore > 0) {
        score += skillScore * 3;
        reasons.push(`skills:${(skillScore * 100).toFixed(0)}%`);
      }
    }

    // Role preference
    const roleScore = (ROLE_SCORE[agent.role] ?? 1) * 0.2;
    score += roleScore;

    // Idle preference
    if (agent.status === "idle") {
      score += 0.5;
      reasons.push("idle");
    }

    if (score > bestScore) {
      bestScore = score;
      bestAgent = agent;
      bestReason = reasons.length > 0 ? reasons.join(",") : `role:${agent.role}`;
    }
  }

  if (!bestAgent) {
    return {
      department_id,
      agent_id: null,
      confidence: dept_confidence * 0.5,
      match_reason: `dept:${department_id ?? "none"} (scoring failed)`,
    };
  }

  // Normalise confidence: dept_confidence * agent scoring
  const agentConfidence = Math.min(1.0, bestScore / 5);
  const confidence = Math.min(0.95, dept_confidence * 0.4 + agentConfidence * 0.6);

  return {
    department_id: bestAgent.department_id ?? department_id,
    agent_id: bestAgent.id,
    confidence,
    match_reason: `dept:${bestAgent.department_id ?? department_id},${bestReason}`,
  };
}
