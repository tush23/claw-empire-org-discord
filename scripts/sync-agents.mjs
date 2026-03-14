#!/usr/bin/env node
/**
 * sync-agents.mjs — Filesystem-as-Source-of-Truth agent/department synchronizer
 *
 * Scans:  agents/[Department]/[Agent]/SKILL.md
 *
 * Rules:
 *   1. Every SKILL.md found at depth-2 under agents/ produces one Agent row.
 *   2. If a depth-1 folder has NO SKILL.md children but has sub-folders that DO,
 *      those sub-folders become a Department on their own (recursive discovery).
 *   3. SKILL.md missing for an agent → logged as an error, agent is skipped.
 *   4. Each Agent maps to EXACTLY ONE SKILL.md (enforced at FS level).
 *   5. Full SKILL.md markdown content is stored in agents.personality (system prompt).
 *
 * Usage:
 *   node scripts/sync-agents.mjs [options]
 *
 * Options:
 *   --clear-db    Cascade-delete ALL agents, departments, and associated data,
 *                 then re-seed from scratch (Zero-State reset).
 *   --dry-run     Preview planned changes without touching the DB.
 *   --db=<path>   Override DB file path (default: claw-empire.sqlite in repo root).
 *   --agents=<path> Override agents root dir (default: agents/ in repo root).
 *   --help, -h    Show this help text.
 */

import { DatabaseSync } from "node:sqlite";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

// ─── Paths ─────────────────────────────────────────────────────────────────────
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

// ─── CLI args ──────────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const argSet = new Set(argv);
const clearDb = argSet.has("--clear-db");
const dryRun = argSet.has("--dry-run");
const dbArg = argv.find((a) => a.startsWith("--db="));
const agentsArg = argv.find((a) => a.startsWith("--agents="));
const dbPath = dbArg ? dbArg.slice(5).trim() : (process.env.DB_PATH ?? path.join(repoRoot, "claw-empire.sqlite"));
const agentsRoot = agentsArg ? agentsArg.slice(9).trim() : path.join(repoRoot, "agents");

if (argSet.has("--help") || argSet.has("-h")) {
  console.log(`
sync-agents.mjs — Filesystem-as-Source-of-Truth agent synchronizer

Scans:  agents/[Department]/[Agent]/SKILL.md

Usage:
  node scripts/sync-agents.mjs [--clear-db] [--dry-run] [--db=PATH] [--agents=PATH]

Options:
  --clear-db       Cascade-delete ALL agents, departments, and associated data
                   then re-seed from scratch ("Zero-State" before sync).
  --dry-run        Preview what would be inserted/updated without writing.
  --db=PATH        Override DB path (default: claw-empire.sqlite)
  --agents=PATH    Override agents root dir (default: agents/)
`);
  process.exit(0);
}

// ─── Department metadata overrides ────────────────────────────────────────────
// Keys must match top-level folder names under agents/
const DEPT_META = {
  ceo_office:   { name: "CEO Office",   name_ko: "경영진",       name_ja: "経営陣",           name_zh: "经营层",    icon: "👑", color: "#f59e0b", sort_order: 0 },
  engineering:  { name: "Engineering",  name_ko: "개발팀",       name_ja: "開発チーム",        name_zh: "开发组",    icon: "💻", color: "#3b82f6", sort_order: 1 },
  product:      { name: "Product",      name_ko: "제품팀",       name_ja: "プロダクトチーム",   name_zh: "产品组",    icon: "📦", color: "#8b5cf6", sort_order: 2 },
  "data-ai":    { name: "Data & AI",    name_ko: "데이터AI팀",   name_ja: "データAIチーム",    name_zh: "数据AI组",  icon: "🤖", color: "#06b6d4", sort_order: 3 },
  growth:       { name: "Growth",       name_ko: "성장팀",       name_ja: "グロースチーム",    name_zh: "增长组",    icon: "📈", color: "#f97316", sort_order: 4 },
  operations:   { name: "Operations",   name_ko: "운영팀",       name_ja: "運営チーム",        name_zh: "运营组",    icon: "⚙️",  color: "#10b981", sort_order: 5 },
};

// ─── Auto-metadata for unknown departments ─────────────────────────────────────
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

function titleCase(slug) {
  return slug
    .split(/[-_]/)
    .map((w) => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
}

function autoDeptMeta(deptId) {
  const lower = deptId.toLowerCase();
  const hit = ICON_HINTS.find(([re]) => re.test(lower));
  const icon = hit ? hit[1] : "📁";
  const color = COLOR_PALETTE[hashIndex(deptId, COLOR_PALETTE.length)];
  const name = titleCase(deptId);
  return { name, name_ko: name, name_ja: name, name_zh: name, icon, color, sort_order: null };
}

// ─── Parsing helpers ────────────────────────────────────────────────────────────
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

// ─── Role inference ─────────────────────────────────────────────────────────────
const VALID_ROLES = new Set(["team_leader", "senior", "junior", "intern"]);
const LEADER_PATTERN = /^(architect|ceo|ml-lead|pm|ux-design|marketing-lead|devops-lead)/i;
const JUNIOR_PATTERN = /^(docs|monitoring|support|copywriter|intern)/i;

function inferRole(agentSlug, fmRole) {
  if (VALID_ROLES.has(fmRole)) return fmRole;
  if (LEADER_PATTERN.test(agentSlug)) return "team_leader";
  if (JUNIOR_PATTERN.test(agentSlug)) return "junior";
  return "senior";
}

// ─── Provider / emoji helpers ────────────────────────────────────────────────────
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
  return (ROLE_PROVIDERS[role] ?? ROLE_PROVIDERS.senior)[idx % (ROLE_PROVIDERS[role] ?? ROLE_PROVIDERS.senior).length];
}

function pickEmoji(role, idx) {
  return (ROLE_EMOJI[role] ?? ROLE_EMOJI.senior)[idx % (ROLE_EMOJI[role] ?? ROLE_EMOJI.senior).length];
}

// ─── DEPT.md parser ─────────────────────────────────────────────────────────────
/**
 * Read a DEPT.md file and return { name, description, icon, color, prompt }.
 * Frontmatter fields → name/description/icon/color.
 * Everything after the closing --- → prompt (raw markdown body).
 * Returns null if the file does not exist.
 */
function parseDeptMd(filePath) {
  if (!existsSync(filePath)) return null;
  const raw = readFileSync(filePath, "utf-8");
  const fm = parseFrontmatter(raw);

  // Extract body: text after the second --- line
  const bodyMatch = raw.match(/^---[\s\S]*?---\n?([\s\S]*)$/);
  const body = bodyMatch ? bodyMatch[1].trim() : "";

  return {
    name:        (fm.name        && !fm.name.startsWith(">"))        ? fm.name.trim()        : null,
    description: (fm.description && !fm.description.startsWith(">")) ? fm.description.trim() : null,
    icon:        fm.icon  ? fm.icon.trim()  : null,
    color:       fm.color ? fm.color.trim() : null,
    prompt:      body || null,
  };
}

// ─── Discovery: Filesystem walker ───────────────────────────────────────────────
/**
 * Recursively walk `dir` looking for the pattern [dept]/[agent]/SKILL.md.
 *
 * Algorithm:
 *   - At each level, list sub-folders.
 *   - If a sub-folder contains SKILL.md directly → it is an Agent of `deptSlug`.
 *   - If a sub-folder has NO SKILL.md but has its own sub-folders → treat it as
 *     a Department in its own right and recurse (supports growth/operations/devops).
 *
 * Returns: Array of { deptSlug, agentSlug, filePath }
 * Warnings: Array of string warning messages
 * deptDirs: Map of { deptSlug → absolute directory path } (for DEPT.md lookup)
 */
function discoverAgents(dir, deptSlug, results = [], warnings = [], deptDirs = {}) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    warnings.push(`⚠  Cannot read directory: ${dir}`);
    return { results, warnings };
  }

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;

    const entryDir = path.join(dir, entry.name);
    const skillFile = path.join(entryDir, "SKILL.md");

    if (existsSync(skillFile)) {
      // This folder is an Agent under deptSlug.
      // Record the dept directory the first time we see this dept.
      if (deptSlug && !deptDirs[deptSlug]) deptDirs[deptSlug] = dir;
      results.push({ deptSlug, agentSlug: entry.name, filePath: skillFile });
    } else {
      // No SKILL.md here — check if sub-folders exist.
      let subDirs;
      try {
        subDirs = readdirSync(entryDir, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith("."));
      } catch {
        subDirs = [];
      }

      if (subDirs.length > 0) {
        // Treat this folder as its own Department and recurse.
        // Record this directory as the dept's home for DEPT.md lookup.
        deptDirs[entry.name] = entryDir;
        warnings.push(
          `ℹ  agents/${deptSlug ? deptSlug + "/" : ""}${entry.name}/ has no SKILL.md — treating as nested department "${entry.name}".`
        );
        discoverAgents(entryDir, entry.name, results, warnings, deptDirs);
      } else {
        // Leaf directory with no SKILL.md and no sub-folders → error.
        warnings.push(
          `✗  agents/${deptSlug}/${entry.name}/ is missing SKILL.md — agent creation skipped.`
        );
      }
    }
  }

  return { results, warnings, deptDirs };
}

// ─── Main ────────────────────────────────────────────────────────────────────────
console.log("╔══════════════════════════════════════════════════════════╗");
console.log("║  Claw-Empire · Agent Sync (Filesystem Source of Truth)  ║");
console.log("╚══════════════════════════════════════════════════════════╝");
console.log(`Agents: ${agentsRoot}`);
console.log(`DB:     ${dbPath}`);
if (dryRun)  console.log("Mode:   DRY RUN — no writes will occur");
if (clearDb) console.log("Mode:   --clear-db — full reset before sync");
console.log("");

// ── Validate agents root ──────────────────────────────────────────────────────
if (!existsSync(agentsRoot)) {
  console.error(`✗ Agents root not found: ${agentsRoot}`);
  console.error("  Create the directory or pass --agents=<path>");
  process.exit(1);
}

// ── Discover all SKILL.md files ───────────────────────────────────────────────
const { results: discovered, warnings, deptDirs } = discoverAgents(agentsRoot, null);

// Print warnings/info
for (const w of warnings) console.log(w);
if (warnings.length) console.log("");

if (discovered.length === 0) {
  console.error(`✗ No SKILL.md files found under ${agentsRoot}`);
  console.error("  Expected pattern: agents/[Department]/[Agent]/SKILL.md");
  process.exit(1);
}

// Group by department for summary
const byDept = {};
for (const item of discovered) {
  (byDept[item.deptSlug] ??= []).push(item);
}

// ── Read DEPT.md for each discovered department ───────────────────────────────
// deptDirs may be missing top-level depts (those discovered as first-level folders).
// Fill gaps: top-level dept folders sit directly under agentsRoot.
for (const dept of Object.keys(byDept)) {
  if (!deptDirs[dept]) {
    const candidate = path.join(agentsRoot, dept);
    if (existsSync(candidate)) deptDirs[dept] = candidate;
  }
}

// Parse DEPT.md for each department → { deptSlug: { name, description, icon, color, prompt } }
const deptMdData = {};
for (const [dept, deptDir] of Object.entries(deptDirs)) {
  if (!byDept[dept]) continue; // only process known depts
  const deptMdPath = path.join(deptDir, "DEPT.md");
  deptMdData[dept] = parseDeptMd(deptMdPath);
}

console.log("Discovered departments and agents:");
for (const [dept, items] of Object.entries(byDept)) {
  const base = DEPT_META[dept] ?? autoDeptMeta(dept);
  const dm   = deptMdData[dept];
  const icon = dm?.icon  ?? base.icon;
  const name = dm?.name  ?? base.name;
  const hasDeptMd = !!dm;
  const deptMdTag = hasDeptMd ? " [DEPT.md ✓]" : " [no DEPT.md]";
  console.log(`  ${icon} ${dept} → "${name}"${deptMdTag} — ${items.length} agent(s)`);
  if (dm?.description) {
    console.log(`     description: ${dm.description.slice(0, 80)}${dm.description.length > 80 ? "…" : ""}`);
  }
  if (dm?.prompt) {
    console.log(`     prompt: ${dm.prompt.length.toLocaleString()} chars`);
  }
  for (const item of items) {
    const rel = path.relative(agentsRoot, item.filePath);
    console.log(`     · ${item.agentSlug}  [${rel}]`);
  }
}
console.log(`  Total: ${discovered.length} agent(s) across ${Object.keys(byDept).length} department(s)`);
console.log("");

if (dryRun) {
  console.log("dry-run: no DB writes. Remove --dry-run to apply.");
  process.exit(0);
}

// ── Validate DB ───────────────────────────────────────────────────────────────
if (!existsSync(dbPath)) {
  console.error(`✗ DB not found: ${dbPath}`);
  console.error("  Start the server once to initialise the DB, then re-run.");
  process.exit(1);
}

const db = new DatabaseSync(dbPath);

try {
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = OFF");
  db.exec("BEGIN EXCLUSIVE");

  // ── A. Deep Clean (Zero-State Reset) ─────────────────────────────────────────
  if (clearDb) {
    console.log("━━━  DEEP CLEAN  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("Purging all agents, departments, and associated metadata…");

    // Delete in safe order (FK off, but still logical)
    const purgeSteps = [
      ["agent_learning_patterns",  "DELETE FROM agent_learning_patterns"],
      ["agent_memories",           "DELETE FROM agent_memories"],
      ["agent_skills",             "DELETE FROM agent_skills"],
      ["meeting_minute_entries",   "DELETE FROM meeting_minute_entries"],
      ["meeting_minutes",          "DELETE FROM meeting_minutes"],
      ["task_logs",                "DELETE FROM task_logs"],
      ["task_interrupt_injections","DELETE FROM task_interrupt_injections"],
      ["subtasks",                 "DELETE FROM subtasks"],
      ["tasks",                    "DELETE FROM tasks"],
      ["messages",                 "DELETE FROM messages"],
      ["agents",                   "DELETE FROM agents"],
      ["departments",              "DELETE FROM departments"],
    ];

    for (const [label, sql] of purgeSteps) {
      try {
        const result = db.prepare(sql.replace("DELETE FROM", "SELECT COUNT(*) AS n FROM")).get();
        db.exec(sql);
        console.log(`  ✓ ${label}: ${result?.n ?? "?"} row(s) deleted`);
      } catch (err) {
        console.log(`  ⚠  ${label}: skipped (${err.message})`);
      }
    }
    console.log("Database is now at Zero-State.");
    console.log("");
  }

  // ── B. Upsert Departments ─────────────────────────────────────────────────────
  const selectDept  = db.prepare("SELECT id FROM departments WHERE id = ?");
  const insertDept  = db.prepare(`
    INSERT INTO departments (id, name, name_ko, name_ja, name_zh, icon, color, sort_order, description, prompt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updateDept  = db.prepare(`
    UPDATE departments
    SET name = ?, name_ko = ?, name_ja = ?, name_zh = ?, icon = ?, color = ?,
        description = ?, prompt = ?
    WHERE id = ?
  `);
  const maxSortRow  = db.prepare("SELECT COALESCE(MAX(sort_order), 90) AS m FROM departments").get();
  let nextSortOrder = (maxSortRow?.m ?? 90) + 10;

  console.log("━━━  DEPARTMENTS  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  for (const dept of Object.keys(byDept)) {
    const base = DEPT_META[dept] ?? autoDeptMeta(dept);
    const dm   = deptMdData[dept]; // DEPT.md data (may be null)

    // DEPT.md fields take precedence over DEPT_META / auto-generated values
    const name        = dm?.name  ?? base.name;
    const icon        = dm?.icon  ?? base.icon;
    const color       = dm?.color ?? base.color;
    const description = dm?.description ?? null;
    const prompt      = dm?.prompt ?? null;

    const existing = selectDept.get(dept);
    if (existing) {
      updateDept.run(name, name, name, name, icon, color, description, prompt, dept);
      const promptTag = prompt ? ` · prompt: ${prompt.length} chars` : "";
      console.log(`  ${icon} ${name} (${dept}) — updated${promptTag}`);
    } else {
      const order = base.sort_order ?? nextSortOrder;
      insertDept.run(dept, name, name, name, name, icon, color, order, description, prompt);
      if (base.sort_order == null) nextSortOrder += 10;
      const promptTag = prompt ? ` · prompt: ${prompt.length} chars` : " · no prompt";
      console.log(`  ${icon} ${name} (${dept}) — created${promptTag}`);
    }
  }
  console.log("");

  // ── C. Upsert Agents + Skills (1 Agent = 1 SKILL.md) ─────────────────────────
  const upsertAgent = db.prepare(`
    INSERT INTO agents
      (id, name, name_ko, department_id, role, acts_as_planning_leader,
       cli_provider, avatar_emoji, personality)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name                    = excluded.name,
      department_id           = excluded.department_id,
      role                    = excluded.role,
      acts_as_planning_leader = excluded.acts_as_planning_leader,
      cli_provider            = excluded.cli_provider,
      avatar_emoji            = excluded.avatar_emoji,
      personality             = excluded.personality
  `);

  // Enforces the 1:1 contract — replace all skills with exactly one.
  const clearAgentSkills = db.prepare("DELETE FROM agent_skills WHERE agent_id = ?");
  const insertSkill = db.prepare(`
    INSERT INTO agent_skills
      (id, agent_id, skill_id, skill_label, skill_repo, proficiency_level)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const PROFICIENCY = { team_leader: 5, senior: 4, junior: 3, intern: 2 };
  let totalAgents = 0;
  let totalErrors = 0;

  console.log("━━━  AGENTS  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  for (const [dept, items] of Object.entries(byDept)) {
    const m = DEPT_META[dept] ?? autoDeptMeta(dept);
    console.log(`${m.icon} ${m.name} [${dept}]`);

    const roleCounters = {};

    for (const item of items) {
      // ── Guard: verify SKILL.md still readable ──────────────────────────────
      if (!existsSync(item.filePath)) {
        console.log(`  ✗ SKILL.md not found at ${item.filePath} — skipping ${item.agentSlug}`);
        totalErrors++;
        continue;
      }

      const raw = readFileSync(item.filePath, "utf-8");
      if (!raw.trim()) {
        console.log(`  ✗ SKILL.md is empty at ${item.filePath} — skipping ${item.agentSlug}`);
        totalErrors++;
        continue;
      }

      const fm = parseFrontmatter(raw);

      // ── Agent attributes ────────────────────────────────────────────────────
      const agentName = (fm.name && !fm.name.startsWith(">"))
        ? fm.name
        : titleCase(item.agentSlug) + " Agent";

      const role = inferRole(item.agentSlug, fm.role);
      const roleIdx = roleCounters[role] ?? 0;
      roleCounters[role] = roleIdx + 1;

      const provider = pickProvider(role, roleIdx);
      const emoji    = pickEmoji(role, roleIdx);

      // ── Skill attributes ────────────────────────────────────────────────────
      // skill_id = agent folder slug (strip -agent suffix if present)
      const skillId = item.agentSlug.replace(/-agent$/, "");
      // skill_repo = relative path to the folder containing SKILL.md
      const skillRepo = path.relative(repoRoot, path.dirname(item.filePath)).replace(/\\/g, "/");
      const proficiency = PROFICIENCY[role] ?? 3;

      // CEO-dept team_leaders are planning leaders (orchestrators)
      const actsAsPlanning = (dept === "ceo_office" || dept === "ceo") && role === "team_leader" ? 1 : 0;

      // Deterministic, human-readable ID: dept--agent
      const agentId = `${dept}--${item.agentSlug}`;

      // Full SKILL.md content → stored as system prompt in personality
      const systemPrompt = raw.trim();

      // ── 1. Upsert agent row ─────────────────────────────────────────────────
      upsertAgent.run(
        agentId, agentName, agentName,
        dept, role, actsAsPlanning,
        provider, emoji,
        systemPrompt,   // ← full SKILL.md content as system prompt
      );

      // ── 2. Replace skill with exactly ONE entry (enforces 1 Agent = 1 SKILL.md) ─
      clearAgentSkills.run(agentId);
      insertSkill.run(randomUUID(), agentId, skillId, agentName, skillRepo, proficiency);

      const leaderTag = actsAsPlanning ? " ★ planning-leader" : "";
      console.log(`  ${emoji} ${agentName}`);
      console.log(`     id: ${agentId}`);
      console.log(`     role: ${role} | provider: ${provider} | proficiency: L${proficiency}${leaderTag}`);
      console.log(`     skill: ${skillId}  →  ${skillRepo}`);

      totalAgents++;
    }

    console.log("");
  }

  db.exec("COMMIT");

  console.log("══════════════════════════════════════════════════════════");
  console.log(`✓ Synced ${totalAgents} agent(s) across ${Object.keys(byDept).length} department(s)`);
  console.log("  Each agent has exactly 1 skill (from its own SKILL.md).");
  if (totalErrors > 0) {
    console.log(`⚠  ${totalErrors} agent(s) skipped due to missing/empty SKILL.md.`);
  }
  console.log("  Run with --clear-db to wipe and re-seed from Zero-State.");
  console.log("══════════════════════════════════════════════════════════");

} catch (err) {
  try { db.exec("ROLLBACK"); } catch { /* ignore */ }
  console.error("\n✗ Fatal error — transaction rolled back.");
  console.error(err);
  process.exit(1);
} finally {
  db.exec("PRAGMA foreign_keys = ON");
  db.close();
}
