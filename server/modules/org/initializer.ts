import type { DatabaseSync } from "node:sqlite";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { scanOrgRoot, type ScanResult } from "./scanner.ts";

export interface InitResult {
  success: boolean;
  departments: number;
  agents: number;
  projects: number;
  error?: string;
}

// Role inference (mirrors scripts/seed-agents.mjs logic)
const VALID_ROLES = new Set(["team_leader", "senior", "junior", "intern"]);
const LEADER_PATTERN = /^(architect|ceo|ml-lead|pm|ux-design|marketing-lead|devops-lead)/i;
const JUNIOR_PATTERN = /^(docs|monitoring|support|copywriter|intern)/i;

function inferRole(folder: string, fmRole?: string): string {
  if (fmRole && VALID_ROLES.has(fmRole)) return fmRole;
  if (LEADER_PATTERN.test(folder)) return "team_leader";
  if (JUNIOR_PATTERN.test(folder)) return "junior";
  return "senior";
}

function parseFrontmatterRole(content: string): string | undefined {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return undefined;
  const roleMatch = match[1].match(/^role:\s*(.+)$/m);
  return roleMatch?.[1]?.trim();
}

function parseFrontmatterName(content: string): string | undefined {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return undefined;
  const nameMatch = match[1].match(/^name:\s*(.+)$/m);
  return nameMatch?.[1]?.trim();
}

const ROLE_PROVIDERS: Record<string, string[]> = {
  team_leader: ["claude", "codex"],
  senior: ["claude", "codex", "gemini"],
  junior: ["gemini", "copilot", "claude"],
  intern: ["copilot", "gemini"],
};

const ROLE_EMOJI: Record<string, string[]> = {
  team_leader: ["🦅", "🧠", "🎯", "👑"],
  senior: ["💡", "🔥", "⚡", "🎨", "🚀"],
  junior: ["🌱", "✨", "🌟", "🌙"],
  intern: ["🐣", "🌿"],
};

function pickProvider(role: string, idx: number): string {
  const pool = ROLE_PROVIDERS[role] ?? ROLE_PROVIDERS.senior;
  return pool[idx % pool.length];
}

function pickEmoji(role: string, idx: number): string {
  const pool = ROLE_EMOJI[role] ?? ROLE_EMOJI.senior;
  return pool[idx % pool.length];
}

const PROFICIENCY: Record<string, number> = { team_leader: 5, senior: 4, junior: 3, intern: 2 };

const DEFAULT_DEPT_COLORS = ["#3b82f6", "#8b5cf6", "#10b981", "#f97316", "#06b6d4", "#f59e0b", "#ef4444", "#ec4899"];

function hashIndex(str: string, len: number): number {
  let h = 0;
  for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h) % len;
}

function titleCase(slug: string): string {
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function defaultIcon(slug: string): string {
  const lower = slug.toLowerCase();
  if (/engineer|dev|tech/.test(lower)) return "💻";
  if (/product/.test(lower)) return "📦";
  if (/data|ai|ml/.test(lower)) return "🤖";
  if (/ops|operat/.test(lower)) return "⚙️";
  if (/market|growth/.test(lower)) return "📈";
  if (/design|ux/.test(lower)) return "🎨";
  if (/ceo|exec/.test(lower)) return "👑";
  return "📁";
}

export async function initializeOrgRoot(orgRoot: string, db: DatabaseSync): Promise<InitResult> {
  const scan: ScanResult = await scanOrgRoot(orgRoot);

  if (!scan.isValid) {
    return { success: false, departments: 0, agents: 0, projects: 0, error: scan.missingRequired.join(", ") };
  }

  try {
    db.exec("PRAGMA foreign_keys = OFF");

    // 1. Upsert org settings
    const orgName = scan.orgJson?.name ?? path.basename(orgRoot);
    const upsertSetting = db.prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    );
    upsertSetting.run("org_root", orgRoot);
    upsertSetting.run("org_name", orgName);
    upsertSetting.run("org_tagline", scan.orgJson?.tagline ?? "");
    upsertSetting.run("org_global_prompt", scan.orgJson?.global_prompt ?? "");
    upsertSetting.run("org_synced_at", new Date().toISOString());

    // 2. Upsert departments
    const maxSortRow = db.prepare("SELECT COALESCE(MAX(sort_order), 90) AS m FROM departments").get() as { m: number };
    let nextSort = maxSortRow.m + 10;

    for (const dept of scan.departments) {
      const existing = db.prepare("SELECT id FROM departments WHERE id = ?").get(dept.slug) as
        | { id: string }
        | undefined;
      const icon = dept.icon ?? defaultIcon(dept.slug);
      const color = dept.color ?? DEFAULT_DEPT_COLORS[hashIndex(dept.slug, DEFAULT_DEPT_COLORS.length)];
      const name = dept.name;

      if (existing) {
        db.prepare("UPDATE departments SET name = ?, icon = ?, color = ? WHERE id = ?").run(
          name,
          icon,
          color,
          dept.slug,
        );
      } else {
        db.prepare(
          `
          INSERT INTO departments (id, slug, name, name_ko, name_ja, name_zh, icon, color, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        ).run(dept.slug, dept.slug, name, name, name, name, icon, color, nextSort);
        nextSort += 10;
      }
    }

    // 3. Upsert agents + skills grouped by dept
    const byDept = new Map<string, typeof scan.agents>();
    for (const agent of scan.agents) {
      const list = byDept.get(agent.dept) ?? [];
      list.push(agent);
      byDept.set(agent.dept, list);
    }

    for (const [dept, agents] of byDept) {
      const roleCounters: Record<string, number> = {};

      for (const agent of agents) {
        const absSkill = path.join(orgRoot, agent.skillPath);
        const raw = existsSync(absSkill) ? readFileSync(absSkill, "utf-8") : "";
        const fmRole = parseFrontmatterRole(raw);
        const fmName = parseFrontmatterName(raw);
        const role = inferRole(agent.role, fmRole);
        const roleIdx = roleCounters[role] ?? 0;
        roleCounters[role] = roleIdx + 1;

        const agentName = fmName ?? titleCase(agent.role.replace(/-agent$/, "")) + " Agent";
        const provider = pickProvider(role, roleIdx);
        const emoji = pickEmoji(role, roleIdx);
        const actsAsPlanning = dept === "ceo" && role === "team_leader" ? 1 : 0;

        const existingAgent = db
          .prepare("SELECT id FROM agents WHERE department_id = ? AND role = ? AND name = ?")
          .get(dept, role, agentName) as { id: string } | undefined;

        const agentId = existingAgent?.id ?? randomUUID();

        db.prepare(
          `
          INSERT INTO agents (id, name, name_ko, department_id, role, acts_as_planning_leader, cli_provider, avatar_emoji)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            department_id = excluded.department_id,
            role = excluded.role,
            acts_as_planning_leader = excluded.acts_as_planning_leader,
            cli_provider = excluded.cli_provider,
            avatar_emoji = excluded.avatar_emoji
        `,
        ).run(agentId, agentName, agentName, dept, role, actsAsPlanning, provider, emoji);

        db.prepare("DELETE FROM agent_skills WHERE agent_id = ?").run(agentId);
        db.prepare(
          `
          INSERT INTO agent_skills (id, agent_id, skill_id, skill_label, skill_repo, proficiency_level)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
        ).run(randomUUID(), agentId, agent.role, agentName, agent.skillRepo, PROFICIENCY[role] ?? 3);
      }
    }

    // 4. Upsert projects
    let projectCount = 0;
    for (const projRelPath of scan.projects) {
      const projectSlug = projRelPath.replace("projects/", "");
      const projectPath = path.join(orgRoot, projRelPath);
      const existingProj = db.prepare("SELECT id FROM projects WHERE project_path = ?").get(projectPath) as
        | { id: string }
        | undefined;

      if (!existingProj) {
        db.prepare(
          `
          INSERT INTO projects (id, name, project_path, core_goal, status)
          VALUES (?, ?, ?, ?, ?)
        `,
        ).run(randomUUID(), titleCase(projectSlug), projectPath, "", "active");
        projectCount++;
      }
    }

    db.exec("PRAGMA foreign_keys = ON");

    return { success: true, departments: scan.departments.length, agents: scan.agents.length, projects: projectCount };
  } catch (err: any) {
    db.exec("PRAGMA foreign_keys = ON");
    return { success: false, departments: 0, agents: 0, projects: 0, error: err.message };
  }
}
