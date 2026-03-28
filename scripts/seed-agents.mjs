#!/usr/bin/env node
/**
 * seed-agents.mjs — Generate department-wise agents from .agents/skills/**\/SKILL.md
 *
 * Discovery rules:
 *   .agents/skills/<dept>/<role>/SKILL.md  → dept = <dept>,  agent = <role>
 *   .agents/skills/<dept>/SKILL.md          → dept = <dept>,  agent = <dept>  (single-agent dept)
 *   .agents/skills/SKILL.md                 → SKIPPED (no department context)
 *
 * Departments are discovered fully dynamically from folder names.
 * DEPT_META provides optional overrides (name, icon, color) for known departments.
 * Unknown departments get auto-generated metadata.
 *
 * Each seed agent is guaranteed exactly ONE skill row (its own SKILL.md).
 *
 * Usage:
 *   node scripts/seed-agents.mjs [options]
 *
 * Options:
 *   --clear-db    Delete all skill-seeded agents + their skills before re-seeding
 *   --dry-run     Preview what would be inserted without writing to the DB
 *   --db=<path>   Path to SQLite DB  (default: claw-empire.sqlite in repo root)
 */

import { DatabaseSync } from "node:sqlite";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

// ─── Paths ────────────────────────────────────────────────────────────────────
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const skillsRoot = path.join(repoRoot, ".agents", "skills");
const defaultDbPath = path.join(repoRoot, "claw-empire.sqlite");

// ─── CLI args ─────────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const argSet = new Set(argv);
const clearDb = argSet.has("--clear-db");
const dryRun = argSet.has("--dry-run");
const dbArg = argv.find((a) => a.startsWith("--db="));
const dbPath = dbArg ? dbArg.slice(5).trim() : (process.env.DB_PATH ?? defaultDbPath);

if (argSet.has("--help") || argSet.has("-h")) {
  console.log(`
Claw-Empire agent seeder — generates agents from .agents/skills/**\/SKILL.md

Usage:
  node scripts/seed-agents.mjs [--clear-db] [--dry-run] [--db=PATH]

Options:
  --clear-db   Delete all previously seeded agents (IDs starting with "skill-seed-")
               and their skills before seeding. Leaves manually created agents alone.
  --dry-run    Show planned changes without writing to the database.
  --db=PATH    Override DB path (default: claw-empire.sqlite)

Folder layout:
  .agents/skills/<dept>/<role>/SKILL.md  →  dept folder = department, role folder = agent
  .agents/skills/<dept>/SKILL.md          →  dept folder = department AND agent (single-agent dept)
  .agents/skills/SKILL.md                 →  SKIPPED — no department context
`);
  process.exit(0);
}

// ─── Department metadata overrides ────────────────────────────────────────────
// Keys match top-level folder names under .agents/skills/
// Any folder NOT listed here gets auto-generated metadata (see autoDeptMeta).
const DEPT_META = {
  ceo: {
    name: "CEO Office", name_ko: "경영진", name_ja: "経営陣", name_zh: "经营层",
    icon: "👑", color: "#f59e0b", sort_order: 0,
  },
  product: {
    name: "Product", name_ko: "제품팀", name_ja: "プロダクトチーム", name_zh: "产品组",
    icon: "📦", color: "#8b5cf6", sort_order: 1,
  },
  engineering: {
    name: "Engineering", name_ko: "개발팀", name_ja: "開発チーム", name_zh: "开发组",
    icon: "💻", color: "#3b82f6", sort_order: 2,
  },
  "data-ai": {
    name: "Data & AI", name_ko: "데이터AI팀", name_ja: "データAIチーム", name_zh: "数据AI组",
    icon: "🤖", color: "#06b6d4", sort_order: 3,
  },
  operations: {
    name: "Operations", name_ko: "운영팀", name_ja: "運営チーム", name_zh: "运营组",
    icon: "⚙️", color: "#10b981", sort_order: 4,
  },
  growth: {
    name: "Growth", name_ko: "성장팀", name_ja: "グロースチーム", name_zh: "增长组",
    icon: "📈", color: "#f97316", sort_order: 5,
  },
};

// ─── Auto-metadata for unknown departments ────────────────────────────────────

const ICON_HINTS = [
  [/ceo|exec|chief/,      "👑"],
  [/engineer|dev|tech/,   "💻"],
  [/product/,             "📦"],
  [/data|ai|ml|nlp/,      "🤖"],
  [/ops|operat/,          "⚙️"],
  [/growth|market/,       "📈"],
  [/design|ux|ui/,        "🎨"],
  [/content|copy|write/,  "✍️"],
  [/finance|biz|revenue/, "💰"],
  [/legal|compliance/,    "⚖️"],
  [/sales|deal/,          "🎯"],
  [/support|help|cs/,     "🤝"],
  [/security|infosec/,    "🔒"],
  [/research|insight/,    "🔬"],
  [/partner|alliance/,    "🤝"],
  [/ads|paid|ppc/,        "📣"],
];

const COLOR_PALETTE = [
  "#3b82f6", "#8b5cf6", "#10b981", "#f97316",
  "#06b6d4", "#f59e0b", "#ef4444", "#ec4899",
  "#84cc16", "#14b8a6", "#a78bfa", "#fb923c",
];

function hashIndex(str, len) {
  let h = 0;
  for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h) % len;
}

/** Title-cases a slug: "data-ai" → "Data AI" */
function titleCase(slug) {
  return slug
    .split("-")
    .map((w) => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
}

/**
 * Generate department metadata for a folder that has no DEPT_META entry.
 * sort_order will be resolved at insertion time (max existing + 10).
 */
function autoDeptMeta(deptId) {
  const lower = deptId.toLowerCase();
  const hit = ICON_HINTS.find(([re]) => re.test(lower));
  const icon = hit ? hit[1] : "📁";
  const color = COLOR_PALETTE[hashIndex(deptId, COLOR_PALETTE.length)];
  const name = titleCase(deptId);
  return { name, name_ko: name, name_ja: name, name_zh: name, icon, color, sort_order: null };
}

// ─── Provider / emoji helpers ─────────────────────────────────────────────────

const ROLE_PROVIDERS = {
  team_leader: ["claude", "codex"],
  senior:      ["claude", "codex", "gemini"],
  junior:      ["gemini", "copilot", "claude"],
  intern:      ["copilot", "gemini"],
};

const ROLE_EMOJI = {
  team_leader: ["🦅", "🧠", "🎯", "👑", "⭐"],
  senior:      ["💡", "🔥", "⚡", "🎨", "🔬", "🚀"],
  junior:      ["🌱", "✨", "🌟", "🌙", "💫", "🐬"],
  intern:      ["🐣", "🌿", "🌼", "🐥"],
};

function pickProvider(role, idx) {
  const pool = ROLE_PROVIDERS[role] ?? ROLE_PROVIDERS.senior;
  return pool[idx % pool.length];
}

function pickEmoji(role, idx) {
  const pool = ROLE_EMOJI[role] ?? ROLE_EMOJI.senior;
  return pool[idx % pool.length];
}

// ─── Parsing helpers ──────────────────────────────────────────────────────────

/**
 * Parse YAML front-matter block (---\nkey: value\n---).
 * Handles multi-line `description: >` by joining continuation lines.
 */
function parseFrontmatter(content) {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return {};
  const lines = match[1].split("\n");
  const out = {};
  let key = null;
  let multiLine = false;
  for (const line of lines) {
    const kv = line.match(/^([a-zA-Z_]+):\s*(>-?|[^>].*)?\s*$/);
    if (kv) {
      key = kv[1];
      const val = (kv[2] ?? "").trim();
      if (val === ">" || val === ">-") {
        out[key] = "";
        multiLine = true;
      } else {
        out[key] = val.replace(/^['"]|['"]$/g, "");
        multiLine = false;
      }
    } else if (multiLine && key && line.startsWith("  ")) {
      out[key] = (out[key] ? out[key] + " " : "") + line.trim();
    }
  }
  return out;
}

/** "backend-dev" → "Backend Dev Agent" (strips trailing -agent suffix before titling) */
function nameFromFolder(folder) {
  return titleCase(folder.replace(/-agent$/, "")) + " Agent";
}

/** Deterministic agent ID from dept + folder slug */
function agentSeedId(dept, folder) {
  return `skill-seed-${dept}-${folder}`;
}

// Role inference
const VALID_ROLES = new Set(["team_leader", "senior", "junior", "intern"]);
const LEADER_PATTERN = /^(architect|ceo|ml-lead|pm|ux-design|marketing-lead|devops-lead)/i;
const JUNIOR_PATTERN = /^(docs|monitoring|support|copywriter|intern)/i;

function inferRole(folder, fmRole) {
  if (VALID_ROLES.has(fmRole)) return fmRole;
  if (LEADER_PATTERN.test(folder)) return "team_leader";
  if (JUNIOR_PATTERN.test(folder)) return "junior";
  return "senior";
}

// ─── Discovery ────────────────────────────────────────────────────────────────

/**
 * Walk .agents/skills/ and collect all valid SKILL.md locations.
 *
 * Returns: Array of { dept, agentFolder, filePath }
 *
 * Rules:
 *   depth-0 (skills/SKILL.md)              → warned and skipped
 *   depth-1 (skills/<dept>/SKILL.md)        → dept-level single-agent
 *   depth-2 (skills/<dept>/<role>/SKILL.md) → nested agent in dept
 *   depth-2 sub-folders without SKILL.md   → ignored
 */
function discoverSkills() {
  const results = [];
  const warnings = [];

  // Root-level SKILL.md — no department context
  if (existsSync(path.join(skillsRoot, "SKILL.md"))) {
    warnings.push(`⚠  Skipping .agents/skills/SKILL.md — no department folder context.`);
    warnings.push(`   Move it into a department sub-folder, e.g. .agents/skills/<dept>/SKILL.md`);
  }

  const deptEntries = readdirSync(skillsRoot, { withFileTypes: true });

  for (const deptEntry of deptEntries) {
    if (!deptEntry.isDirectory() || deptEntry.name.startsWith(".")) continue;
    const dept = deptEntry.name;
    const deptDir = path.join(skillsRoot, dept);

    // dept-level SKILL.md → single-agent department
    if (existsSync(path.join(deptDir, "SKILL.md"))) {
      results.push({ dept, agentFolder: dept, filePath: path.join(deptDir, "SKILL.md") });
    }

    // Sub-folders → one agent each
    const roleEntries = readdirSync(deptDir, { withFileTypes: true });
    for (const roleEntry of roleEntries) {
      if (!roleEntry.isDirectory() || roleEntry.name.startsWith(".")) continue;
      const skillFile = path.join(deptDir, roleEntry.name, "SKILL.md");
      if (existsSync(skillFile)) {
        results.push({ dept, agentFolder: roleEntry.name, filePath: skillFile });
      }
    }
  }

  return { results, warnings };
}

// ─── Main ─────────────────────────────────────────────────────────────────────

console.log("╔══════════════════════════════════════════════╗");
console.log("║  Claw-Empire · Agent Seeder                  ║");
console.log("╚══════════════════════════════════════════════╝");
console.log(`Skills: ${skillsRoot}`);
console.log(`DB:     ${dbPath}`);
if (dryRun) console.log("Mode:   dry-run (no writes)");
if (clearDb) console.log("Mode:   --clear-db enabled");
console.log("");

const { results: skillFiles, warnings } = discoverSkills();

for (const w of warnings) console.log(w);
if (warnings.length) console.log("");

if (skillFiles.length === 0) {
  console.error(`✗ No SKILL.md files found under ${skillsRoot}`);
  process.exit(1);
}

// Group by dept for summary
const byDept = {};
for (const sf of skillFiles) {
  (byDept[sf.dept] ??= []).push(sf);
}

console.log("Discovered departments and skills:");
for (const [dept, sfs] of Object.entries(byDept)) {
  const m = DEPT_META[dept] ?? autoDeptMeta(dept);
  const tag = DEPT_META[dept] ? "" : " (auto)";
  console.log(`  ${m.icon} ${dept} → "${m.name}"${tag} — ${sfs.length} skill(s)`);
  for (const sf of sfs) {
    const label = sf.agentFolder === dept ? `${sf.agentFolder}  [dept-level]` : sf.agentFolder;
    console.log(`     · ${label}`);
  }
}
console.log(`  Total: ${skillFiles.length} agent(s) across ${Object.keys(byDept).length} department(s)`);
console.log("");

if (dryRun) {
  console.log("dry-run: no DB writes. Remove --dry-run to apply.");
  process.exit(0);
}

if (!existsSync(dbPath)) {
  console.error(`✗ DB not found: ${dbPath}`);
  console.error("  Start the server once to create the DB, then re-run this script.");
  process.exit(1);
}

const db = new DatabaseSync(dbPath);

try {
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = OFF");

  // ── Clear seeded data if requested ──────────────────────────────────────────
  if (clearDb) {
    const seededAgents = db
      .prepare("SELECT id FROM agents WHERE id LIKE 'skill-seed-%'")
      .all();
    if (seededAgents.length > 0) {
      db.exec("DELETE FROM agent_skills WHERE agent_id LIKE 'skill-seed-%'");
      db.exec("DELETE FROM agents WHERE id LIKE 'skill-seed-%'");
      console.log(`Cleared ${seededAgents.length} previously seeded agent(s).`);
    } else {
      console.log("No previously seeded agents found — nothing to clear.");
    }
    console.log("");
  }

  // ── Upsert departments ───────────────────────────────────────────────────────
  const selectDept = db.prepare("SELECT id FROM departments WHERE id = ?");
  const insertDept = db.prepare(`
    INSERT INTO departments (id, slug, name, name_ko, name_ja, name_zh, icon, color, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updateDept = db.prepare(`
    UPDATE departments
    SET slug = ?, name = ?, name_ko = ?, name_ja = ?, name_zh = ?, icon = ?, color = ?
    WHERE id = ?
  `);

  // Safe sort_order for brand-new departments: max(existing) + 10
  const maxSortRow = db.prepare("SELECT COALESCE(MAX(sort_order), 90) AS m FROM departments").get();
  let nextSortOrder = (maxSortRow?.m ?? 90) + 10;

  console.log("Upserting departments...");
  for (const dept of Object.keys(byDept)) {
    const m = DEPT_META[dept] ?? autoDeptMeta(dept);
    const slug = dept === 'growth' ? 'marketing' : dept; // Map growth to marketing slug
    const existing = selectDept.get(dept);
    if (existing) {
      updateDept.run(slug, m.name, m.name_ko, m.name_ja, m.name_zh, m.icon, m.color, dept);
      console.log(`  ${m.icon} ${m.name} (${dept}) — updated`);
    } else {
      // Use explicit sort_order from DEPT_META if available, otherwise auto-increment
      const order = m.sort_order ?? nextSortOrder;
      insertDept.run(dept, slug, m.name, m.name_ko, m.name_ja, m.name_zh, m.icon, m.color, order);
      if (m.sort_order == null) nextSortOrder += 10;
      console.log(`  ${m.icon} ${m.name} (${dept}) — created`);
    }
  }
  console.log("");

  // ── Upsert agents + skills ───────────────────────────────────────────────────
  const upsertAgent = db.prepare(`
    INSERT INTO agents
      (id, name, name_ko, department_id, role, acts_as_planning_leader,
       cli_provider, avatar_emoji, personality)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name              = excluded.name,
      department_id     = excluded.department_id,
      role              = excluded.role,
      acts_as_planning_leader = excluded.acts_as_planning_leader,
      cli_provider      = excluded.cli_provider,
      avatar_emoji      = excluded.avatar_emoji,
      personality       = excluded.personality
  `);

  // Clears all existing skills for a seed agent so it always has exactly one.
  const clearAgentSkills = db.prepare(
    "DELETE FROM agent_skills WHERE agent_id = ?"
  );

  const insertSkill = db.prepare(`
    INSERT INTO agent_skills
      (id, agent_id, skill_id, skill_label, skill_repo, proficiency_level)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const PROFICIENCY = { team_leader: 5, senior: 4, junior: 3, intern: 2 };

  let totalAgents = 0;

  for (const [dept, sfs] of Object.entries(byDept)) {
    const m = DEPT_META[dept] ?? autoDeptMeta(dept);
    console.log(`${m.icon} ${m.name} [${dept}]`);

    const roleCounters = {};

    for (const sf of sfs) {
      const raw = readFileSync(sf.filePath, "utf-8");
      const fm = parseFrontmatter(raw);

      // Resolve agent name and role
      const agentName = fm.name && !fm.name.startsWith(">")
        ? fm.name
        : nameFromFolder(sf.agentFolder);
      const role = inferRole(sf.agentFolder, fm.role);

      const roleIdx = roleCounters[role] ?? 0;
      roleCounters[role] = roleIdx + 1;

      const provider = pickProvider(role, roleIdx);
      const emoji = pickEmoji(role, roleIdx);
      const personality = fm.description
        ? fm.description.replace(/\s+/g, " ").trim().slice(0, 200)
        : null;

      // CEO dept team_leaders act as planning leaders (orchestrators)
      const actsAsPlanning = dept === "ceo" && role === "team_leader" ? 1 : 0;

      const agentId = agentSeedId(dept, sf.agentFolder);

      // skill_id strips trailing "-agent" suffix (e.g. "backend-dev-agent" → "backend-dev")
      const skillId = sf.agentFolder.replace(/-agent$/, "");
      // skill_repo = relative path to the folder containing SKILL.md
      const skillRepo = path
        .relative(repoRoot, path.dirname(sf.filePath))
        .replace(/\\/g, "/");
      const proficiency = PROFICIENCY[role] ?? 3;

      // 1. Upsert the agent row
      upsertAgent.run(
        agentId, agentName, agentName, dept, role,
        actsAsPlanning, provider, emoji, personality,
      );

      // 2. Replace skills with exactly one entry from this SKILL.md
      clearAgentSkills.run(agentId);
      insertSkill.run(randomUUID(), agentId, skillId, agentName, skillRepo, proficiency);

      const tag = actsAsPlanning ? " ★ planning-leader" : "";
      const isSingleAgentDept = sf.agentFolder === dept;
      const deptTag = isSingleAgentDept ? " [dept-level]" : "";
      console.log(`  ${emoji} ${agentName}${deptTag}`);
      console.log(`     role: ${role} | provider: ${provider} | proficiency: L${proficiency}${tag}`);
      console.log(`     skill: ${skillId}  →  ${skillRepo}`);

      totalAgents++;
    }

    console.log("");
  }

  console.log("══════════════════════════════════════════════");
  console.log(`✓ Seeded ${totalAgents} agent(s) across ${Object.keys(byDept).length} department(s)`);
  console.log(`  Each agent has exactly 1 skill (from its own SKILL.md).`);
  console.log(`  Run with --clear-db to wipe and re-seed from scratch.`);
  console.log("══════════════════════════════════════════════");
} finally {
  db.exec("PRAGMA foreign_keys = ON");
  db.close();
}
