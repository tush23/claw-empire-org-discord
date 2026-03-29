# Org Onboarding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a complete organizational onboarding system that lets users connect a local folder to AION, auto-discovers agents + departments + knowledge docs, syncs them to SQLite, and injects global knowledge into all agent prompts.

**Architecture:** Scanner/Scaffolder server services behind 5 REST endpoints, a prompt-enrichment extension for org knowledge injection, a task-completion resync hook, a 4-step OnboardingWizard React component, and an updated OrgGuidePanel with live sync status. All data maps to existing DB tables (no new tables).

**Tech Stack:** TypeScript, Node.js ESM, Express 5, `node:sqlite` DatabaseSync, `node:fs`, React 19, Tailwind CSS, `lucide-react`, Radix Dialog, existing WebSocket hub, Vitest.

**Spec:** `conductor/aion-onboarding-spec.md`

**Route registration:** New endpoints go into `server/modules/routes/org.ts`, registered via `server/modules/routes.ts` (already imports `registerOrgRoutes`).

**Critical convention:** All new code uses `.agents/skills/<dept>/<role>/SKILL.md` — matching existing `scripts/seed-agents.mjs`. Never use `Departments/` folder names.

---

## File Map

| File | Action | Task |
|---|---|---|
| `server/modules/org/scanner.ts` | Create | 1 |
| `server/modules/org/scaffolder.ts` | Create | 2 |
| `server/modules/org/initializer.ts` | Create | 3 |
| `server/modules/org/scanner.test.ts` | Create | 1 |
| `server/modules/org/scaffolder.test.ts` | Create | 2 |
| `server/modules/routes/org.ts` | Modify — add 5 new endpoints | 4 |
| `server/modules/routes/org.test.ts` | Modify — add tests for new endpoints | 4 |
| `server/modules/workflow/core/prompt-enrichment-tools.ts` | Modify — add Block 0 org knowledge | 5 |
| `server/modules/workflow/orchestration/run-complete-handler.ts` | Modify — add resync hook | 6 |
| `src/types/index.ts` | Modify — add WSEventType entries | 7 |
| `src/api/org.ts` | Create — frontend API client | 8 |
| `src/components/org/OnboardingWizard.tsx` | Create | 9 |
| `src/app/AppMainLayout.tsx` | Modify — show wizard when org not connected | 10 |
| `src/components/OrgGuidePanel.tsx` | Modify — live sync status display | 11 |

---

## Task 1: Scanner Service

**Files:**
- Create: `server/modules/org/scanner.ts`
- Create: `server/modules/org/scanner.test.ts`

- [ ] **Step 1: Write the failing test**

Create `server/modules/org/scanner.test.ts`:

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { scanOrgRoot } from './scanner.ts'

function mkTmp(name: string): string {
  const p = join(tmpdir(), `aion-test-${name}-${Date.now()}`)
  mkdirSync(p, { recursive: true })
  return p
}

describe('scanOrgRoot', () => {
  let root: string
  beforeEach(() => { root = mkTmp('scan') })
  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  it('returns isValid=false when .agents/skills is missing', async () => {
    const r = await scanOrgRoot(root)
    expect(r.isValid).toBe(false)
    expect(r.missingRequired).toContain('.agents/skills/')
  })

  it('returns isValid=true with one SKILL.md found', async () => {
    mkdirSync(join(root, '.agents', 'skills', 'engineering', 'architect'), { recursive: true })
    writeFileSync(join(root, '.agents', 'skills', 'engineering', 'architect', 'SKILL.md'), '# Architect\nrole: team_leader')
    const r = await scanOrgRoot(root)
    expect(r.isValid).toBe(true)
    expect(r.agents).toHaveLength(1)
    expect(r.agents[0].dept).toBe('engineering')
    expect(r.agents[0].role).toBe('architect')
    expect(r.departments).toHaveLength(1)
    expect(r.departments[0].slug).toBe('engineering')
  })

  it('reads org.json when present', async () => {
    mkdirSync(join(root, '.aion'), { recursive: true })
    mkdirSync(join(root, '.agents', 'skills', 'ops'), { recursive: true })
    writeFileSync(join(root, '.agents', 'skills', 'ops', 'SKILL.md'), '# Ops')
    writeFileSync(join(root, '.aion', 'org.json'), JSON.stringify({ name: 'Test Co', tagline: 'T', global_prompt: 'Be good.' }))
    const r = await scanOrgRoot(root)
    expect(r.orgJson?.name).toBe('Test Co')
  })

  it('discovers knowledge files', async () => {
    mkdirSync(join(root, '.agents', 'skills', 'eng'), { recursive: true })
    writeFileSync(join(root, '.agents', 'skills', 'eng', 'SKILL.md'), '# Eng')
    mkdirSync(join(root, 'knowledge'), { recursive: true })
    writeFileSync(join(root, 'knowledge', 'brand-voice.md'), '# Brand Voice')
    const r = await scanOrgRoot(root)
    expect(r.knowledgeFiles).toContain('knowledge/brand-voice.md')
  })

  it('discovers projects folders', async () => {
    mkdirSync(join(root, '.agents', 'skills', 'dev'), { recursive: true })
    writeFileSync(join(root, '.agents', 'skills', 'dev', 'SKILL.md'), '# Dev')
    mkdirSync(join(root, 'projects', 'my-app'), { recursive: true })
    writeFileSync(join(root, 'projects', 'my-app', 'product.md'), '# My App')
    const r = await scanOrgRoot(root)
    expect(r.projects).toContain('projects/my-app')
  })
})
```

- [ ] **Step 2: Run to verify failure**

```bash
cd server && npx vitest run modules/org/scanner.test.ts
```
Expected: FAIL — `Cannot find module './scanner.ts'`

- [ ] **Step 3: Create scanner.ts**

Create `server/modules/org/scanner.ts`:

```typescript
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

export interface OrgJson {
  name: string
  tagline?: string
  global_prompt?: string
}

export interface ScannedDepartment {
  slug: string
  name: string
  icon?: string
  color?: string
  agentCount: number
  hasDeptJson: boolean
}

export interface ScannedAgent {
  dept: string
  role: string
  skillPath: string   // relative to orgRoot, e.g. ".agents/skills/engineering/architect/SKILL.md"
  skillRepo: string   // DB skill_repo format: "local/.agents/skills/engineering/architect"
}

export interface ScanResult {
  isValid: boolean
  orgJson: OrgJson | null
  departments: ScannedDepartment[]
  agents: ScannedAgent[]
  knowledgeFiles: string[]   // relative paths from orgRoot
  projects: string[]         // relative paths from orgRoot
  missingRequired: string[]
  warnings: string[]
}

export async function scanOrgRoot(orgRoot: string): Promise<ScanResult> {
  const missingRequired: string[] = []
  const warnings: string[] = []

  // 1. Check .agents/skills/ exists
  const skillsRoot = path.join(orgRoot, '.agents', 'skills')
  if (!existsSync(skillsRoot)) {
    missingRequired.push('.agents/skills/')
    return { isValid: false, orgJson: null, departments: [], agents: [], knowledgeFiles: [], projects: [], missingRequired, warnings }
  }

  // 2. Read .aion/org.json (optional)
  let orgJson: OrgJson | null = null
  const orgJsonPath = path.join(orgRoot, '.aion', 'org.json')
  if (existsSync(orgJsonPath)) {
    try {
      orgJson = JSON.parse(readFileSync(orgJsonPath, 'utf-8')) as OrgJson
    } catch {
      warnings.push('.aion/org.json is not valid JSON — skipped')
    }
  } else {
    warnings.push('.aion/org.json not found — using folder name as org name')
  }

  // 3. Discover departments and agents
  const departments: ScannedDepartment[] = []
  const agents: ScannedAgent[] = []

  const deptEntries = readdirSync(skillsRoot, { withFileTypes: true })
    .filter(e => e.isDirectory() && !e.name.startsWith('.'))

  for (const deptEntry of deptEntries) {
    const dept = deptEntry.name
    const deptDir = path.join(skillsRoot, dept)
    let agentCount = 0

    // Read optional dept.json
    let deptMeta: { name?: string; icon?: string; color?: string } = {}
    const deptJsonPath = path.join(deptDir, 'dept.json')
    if (existsSync(deptJsonPath)) {
      try {
        deptMeta = JSON.parse(readFileSync(deptJsonPath, 'utf-8'))
      } catch {
        warnings.push(`${dept}/dept.json is invalid JSON — skipped`)
      }
    }

    // Dept-level SKILL.md (single-agent department)
    if (existsSync(path.join(deptDir, 'SKILL.md'))) {
      const relPath = path.join('.agents', 'skills', dept, 'SKILL.md').replace(/\\/g, '/')
      agents.push({
        dept,
        role: dept,
        skillPath: relPath,
        skillRepo: `local/.agents/skills/${dept}`,
      })
      agentCount++
    }

    // Sub-role SKILL.md files
    const roleEntries = readdirSync(deptDir, { withFileTypes: true })
      .filter(e => e.isDirectory() && !e.name.startsWith('.'))

    for (const roleEntry of roleEntries) {
      const skillFile = path.join(deptDir, roleEntry.name, 'SKILL.md')
      if (existsSync(skillFile)) {
        const relPath = path.join('.agents', 'skills', dept, roleEntry.name, 'SKILL.md').replace(/\\/g, '/')
        agents.push({
          dept,
          role: roleEntry.name,
          skillPath: relPath,
          skillRepo: `local/.agents/skills/${dept}/${roleEntry.name}`,
        })
        agentCount++
      }
    }

    if (agentCount === 0) {
      warnings.push(`Department "${dept}" has no SKILL.md files — skipped`)
      continue
    }

    departments.push({
      slug: dept,
      name: deptMeta.name ?? titleCase(dept),
      icon: deptMeta.icon,
      color: deptMeta.color,
      agentCount,
      hasDeptJson: existsSync(deptJsonPath),
    })
  }

  if (agents.length === 0) {
    missingRequired.push('At least one SKILL.md in .agents/skills/<dept>/')
    return { isValid: false, orgJson, departments, agents, knowledgeFiles: [], projects: [], missingRequired, warnings }
  }

  // 4. Discover knowledge files
  const knowledgeFiles: string[] = []
  const knowledgeDir = path.join(orgRoot, 'knowledge')
  if (existsSync(knowledgeDir)) {
    const files = readdirSync(knowledgeDir).filter(f => f.endsWith('.md'))
    for (const f of files) {
      knowledgeFiles.push(`knowledge/${f}`)
    }
  }

  // 5. Discover projects
  const projects: string[] = []
  const projectsDir = path.join(orgRoot, 'projects')
  if (existsSync(projectsDir)) {
    const entries = readdirSync(projectsDir, { withFileTypes: true })
      .filter(e => e.isDirectory() && !e.name.startsWith('.'))
    for (const e of entries) {
      projects.push(`projects/${e.name}`)
    }
  }

  return { isValid: true, orgJson, departments, agents, knowledgeFiles, projects, missingRequired, warnings }
}

function titleCase(slug: string): string {
  return slug.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}
```

- [ ] **Step 4: Run tests to verify pass**

```bash
cd server && npx vitest run modules/org/scanner.test.ts
```
Expected: 5 tests pass.

- [ ] **Step 5: Commit**

```bash
git add server/modules/org/scanner.ts server/modules/org/scanner.test.ts
git commit -m "feat(onboarding): add org folder scanner service"
```

---

## Task 2: Scaffolder Service

**Files:**
- Create: `server/modules/org/scaffolder.ts`
- Create: `server/modules/org/scaffolder.test.ts`

- [ ] **Step 1: Write the failing test**

Create `server/modules/org/scaffolder.test.ts`:

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdirSync, existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { scaffoldOrgRoot } from './scaffolder.ts'

function mkTmp(name: string): string {
  const p = join(tmpdir(), `aion-test-scaffold-${name}-${Date.now()}`)
  mkdirSync(p, { recursive: true })
  return p
}

describe('scaffoldOrgRoot', () => {
  let root: string
  beforeEach(() => { root = mkTmp('scaffold') })
  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  it('creates the full standard structure in an empty folder', async () => {
    const r = await scaffoldOrgRoot(root)
    expect(r.success).toBe(true)
    expect(existsSync(join(root, '.aion', 'org.json'))).toBe(true)
    expect(existsSync(join(root, '.agents', 'skills', 'engineering', 'architect', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(root, 'knowledge', 'brand-voice.md'))).toBe(true)
    expect(existsSync(join(root, 'projects', 'my-project', 'product.md'))).toBe(true)
    expect(r.created.length).toBeGreaterThan(0)
  })

  it('never overwrites existing files', async () => {
    // Pre-create org.json with custom content
    mkdirSync(join(root, '.aion'), { recursive: true })
    const original = JSON.stringify({ name: 'My Existing Org', global_prompt: 'custom' })
    require('node:fs').writeFileSync(join(root, '.aion', 'org.json'), original)

    await scaffoldOrgRoot(root)

    // Content must be unchanged
    const content = readFileSync(join(root, '.aion', 'org.json'), 'utf-8')
    expect(JSON.parse(content).name).toBe('My Existing Org')
  })

  it('reports skipped for existing files', async () => {
    mkdirSync(join(root, '.aion'), { recursive: true })
    require('node:fs').writeFileSync(join(root, '.aion', 'org.json'), '{}')
    const r = await scaffoldOrgRoot(root)
    expect(r.skipped).toContain('.aion/org.json')
  })
})
```

- [ ] **Step 2: Run to verify failure**

```bash
cd server && npx vitest run modules/org/scaffolder.test.ts
```
Expected: FAIL — `Cannot find module './scaffolder.ts'`

- [ ] **Step 3: Create scaffolder.ts**

Create `server/modules/org/scaffolder.ts`:

```typescript
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

export interface ScaffoldResult {
  success: boolean
  created: string[]
  skipped: string[]
  error?: string
}

interface FileSpec { relPath: string; content: string }

const TEMPLATE_FILES: FileSpec[] = [
  {
    relPath: '.aion/org.json',
    content: JSON.stringify({
      name: 'My AION Organization',
      tagline: 'Autonomous AI Workforce',
      global_prompt: 'You are part of this organization. Follow company standards at all times.',
    }, null, 2),
  },
  {
    relPath: '.agents/skills/engineering/architect/SKILL.md',
    content: `---
name: Architect Agent
role: team_leader
description: >
  Senior system architect. Designs scalable, maintainable solutions.
  Reviews code for architectural concerns and leads technical strategy.
---

# Architect Agent

## Core Responsibilities
- System design and architecture planning
- Code review and technical standards enforcement
- Breaking down complex tasks into implementable sub-tasks

## Guidelines
- Always write tests before implementation (TDD)
- Prefer simple solutions over complex ones (YAGNI)
- Document architectural decisions in task reports
`,
  },
  {
    relPath: '.agents/skills/engineering/senior-dev/SKILL.md',
    content: `---
name: Senior Developer Agent
role: senior
description: >
  Full-stack senior developer. Implements features, fixes bugs,
  and mentors junior agents.
---

# Senior Developer Agent

## Core Responsibilities
- Feature implementation with clean, tested code
- Bug investigation and resolution
- Code review participation

## Guidelines
- Write unit tests for all new functions
- Use TypeScript strict mode
- Follow existing codebase patterns
`,
  },
  {
    relPath: '.agents/skills/operations/ops-lead/SKILL.md',
    content: `---
name: Operations Lead Agent
role: team_leader
description: >
  Infrastructure and operations specialist. Manages deployments,
  monitors system health, and maintains reliability.
---

# Operations Lead Agent

## Core Responsibilities
- Deployment orchestration and monitoring
- Infrastructure as code management
- Incident response and post-mortems
`,
  },
  {
    relPath: 'knowledge/brand-voice.md',
    content: `# Brand Voice Guidelines

## Tone
- Professional but approachable
- Clear and concise — no jargon without explanation
- Action-oriented

## Writing Standards
- Use active voice
- Short sentences (max 25 words)
- Headlines in title case
`,
  },
  {
    relPath: 'knowledge/engineering-standards.md',
    content: `# Engineering Standards

## Code Quality
- All code must have unit tests
- TypeScript strict mode required
- No commented-out code in commits

## Git Workflow
- One logical change per commit
- Commit messages: \`type(scope): description\`
- Branch naming: \`feat/\`, \`fix/\`, \`chore/\`
`,
  },
  {
    relPath: 'projects/my-project/product.md',
    content: `# Product Definition

## Overview
Describe the product here.

## Core Goals
- Goal 1
- Goal 2

## Target Users
Describe your target users.
`,
  },
  {
    relPath: 'projects/my-project/tech-stack.md',
    content: `# Tech Stack

## Frontend
- Framework:
- Styling:

## Backend
- Runtime:
- Database:

## Deployment
- Platform:
`,
  },
  {
    relPath: 'projects/my-project/workflow.md',
    content: `# Workflow & Guidelines

## Development Process
1. Create task in AION
2. Agent implements with TDD
3. Review and approve
4. Deploy

## Contribution Rules
- Always branch from main
- PRs require passing tests
`,
  },
]

export async function scaffoldOrgRoot(orgRoot: string): Promise<ScaffoldResult> {
  const created: string[] = []
  const skipped: string[] = []

  try {
    for (const spec of TEMPLATE_FILES) {
      const absPath = path.join(orgRoot, spec.relPath)
      const relPath = spec.relPath.replace(/\\/g, '/')

      if (existsSync(absPath)) {
        skipped.push(relPath)
        continue
      }

      // Create parent directories
      mkdirSync(path.dirname(absPath), { recursive: true })
      writeFileSync(absPath, spec.content, 'utf-8')
      created.push(relPath)
    }

    return { success: true, created, skipped }
  } catch (err: any) {
    return { success: false, created, skipped, error: err.message }
  }
}
```

- [ ] **Step 4: Fix test import (Node 23 ESM)**

The test uses `require('node:fs')` inline. Update the test's beforeEach to use the top-level `writeFileSync` import instead:

In `scaffolder.test.ts`, replace the two `require('node:fs').writeFileSync(...)` calls with the already-imported `writeFileSync`:
```typescript
// Replace:
require('node:fs').writeFileSync(join(root, '.aion', 'org.json'), original)
// With:
writeFileSync(join(root, '.aion', 'org.json'), original)
```

- [ ] **Step 5: Run tests to verify pass**

```bash
cd server && npx vitest run modules/org/scaffolder.test.ts
```
Expected: 3 tests pass.

- [ ] **Step 6: Commit**

```bash
git add server/modules/org/scaffolder.ts server/modules/org/scaffolder.test.ts
git commit -m "feat(onboarding): add org folder scaffolder service"
```

---

## Task 3: Initializer Service

**Files:**
- Create: `server/modules/org/initializer.ts`

- [ ] **Step 1: Create initializer.ts**

This service syncs a scanned org into the SQLite database. It replicates the core logic of `scripts/seed-agents.mjs` as a TypeScript function callable from a route handler.

Create `server/modules/org/initializer.ts`:

```typescript
import type { DatabaseSync } from 'node:sqlite'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { scanOrgRoot, type ScanResult } from './scanner.ts'

export interface InitResult {
  success: boolean
  departments: number
  agents: number
  projects: number
  error?: string
}

// Role inference (mirrors scripts/seed-agents.mjs logic)
const VALID_ROLES = new Set(['team_leader', 'senior', 'junior', 'intern'])
const LEADER_PATTERN = /^(architect|ceo|ml-lead|pm|ux-design|marketing-lead|devops-lead)/i
const JUNIOR_PATTERN = /^(docs|monitoring|support|copywriter|intern)/i

function inferRole(folder: string, fmRole?: string): string {
  if (fmRole && VALID_ROLES.has(fmRole)) return fmRole
  if (LEADER_PATTERN.test(folder)) return 'team_leader'
  if (JUNIOR_PATTERN.test(folder)) return 'junior'
  return 'senior'
}

function parseFrontmatterRole(content: string): string | undefined {
  const match = content.match(/^---\n([\s\S]*?)\n---/)
  if (!match) return undefined
  const roleMatch = match[1].match(/^role:\s*(.+)$/m)
  return roleMatch?.[1]?.trim()
}

function parseFrontmatterName(content: string): string | undefined {
  const match = content.match(/^---\n([\s\S]*?)\n---/)
  if (!match) return undefined
  const nameMatch = match[1].match(/^name:\s*(.+)$/m)
  return nameMatch?.[1]?.trim()
}

const ROLE_PROVIDERS: Record<string, string[]> = {
  team_leader: ['claude', 'codex'],
  senior: ['claude', 'codex', 'gemini'],
  junior: ['gemini', 'copilot', 'claude'],
  intern: ['copilot', 'gemini'],
}

const ROLE_EMOJI: Record<string, string[]> = {
  team_leader: ['🦅', '🧠', '🎯', '👑'],
  senior: ['💡', '🔥', '⚡', '🎨', '🚀'],
  junior: ['🌱', '✨', '🌟', '🌙'],
  intern: ['🐣', '🌿'],
}

function pickProvider(role: string, idx: number): string {
  const pool = ROLE_PROVIDERS[role] ?? ROLE_PROVIDERS.senior
  return pool[idx % pool.length]
}

function pickEmoji(role: string, idx: number): string {
  const pool = ROLE_EMOJI[role] ?? ROLE_EMOJI.senior
  return pool[idx % pool.length]
}

const PROFICIENCY: Record<string, number> = { team_leader: 5, senior: 4, junior: 3, intern: 2 }

const DEFAULT_DEPT_COLORS = [
  '#3b82f6', '#8b5cf6', '#10b981', '#f97316',
  '#06b6d4', '#f59e0b', '#ef4444', '#ec4899',
]

function hashIndex(str: string, len: number): number {
  let h = 0
  for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0
  return Math.abs(h) % len
}

function titleCase(slug: string): string {
  return slug.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

function defaultIcon(slug: string): string {
  const lower = slug.toLowerCase()
  if (/engineer|dev|tech/.test(lower)) return '💻'
  if (/product/.test(lower)) return '📦'
  if (/data|ai|ml/.test(lower)) return '🤖'
  if (/ops|operat/.test(lower)) return '⚙️'
  if (/market|growth/.test(lower)) return '📈'
  if (/design|ux/.test(lower)) return '🎨'
  if (/ceo|exec/.test(lower)) return '👑'
  return '📁'
}

export async function initializeOrgRoot(orgRoot: string, db: DatabaseSync): Promise<InitResult> {
  const scan: ScanResult = await scanOrgRoot(orgRoot)

  if (!scan.isValid) {
    return { success: false, departments: 0, agents: 0, projects: 0, error: scan.missingRequired.join(', ') }
  }

  try {
    db.exec('PRAGMA foreign_keys = OFF')

    // 1. Upsert org settings
    const orgName = scan.orgJson?.name ?? path.basename(orgRoot)
    const upsertSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    upsertSetting.run('org_root', orgRoot)
    upsertSetting.run('org_name', orgName)
    upsertSetting.run('org_tagline', scan.orgJson?.tagline ?? '')
    upsertSetting.run('org_global_prompt', scan.orgJson?.global_prompt ?? '')
    upsertSetting.run('org_synced_at', new Date().toISOString())

    // 2. Upsert departments
    const maxSortRow = db.prepare('SELECT COALESCE(MAX(sort_order), 90) AS m FROM departments').get() as { m: number }
    let nextSort = maxSortRow.m + 10

    for (const dept of scan.departments) {
      const existing = db.prepare('SELECT id FROM departments WHERE id = ?').get(dept.slug) as { id: string } | undefined
      const icon = dept.icon ?? defaultIcon(dept.slug)
      const color = dept.color ?? DEFAULT_DEPT_COLORS[hashIndex(dept.slug, DEFAULT_DEPT_COLORS.length)]
      const name = dept.name

      if (existing) {
        db.prepare('UPDATE departments SET name = ?, icon = ?, color = ? WHERE id = ?').run(name, icon, color, dept.slug)
      } else {
        db.prepare(`
          INSERT INTO departments (id, slug, name, name_ko, name_ja, name_zh, icon, color, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(dept.slug, dept.slug, name, name, name, name, icon, color, nextSort)
        nextSort += 10
      }
    }

    // 3. Upsert agents + skills grouped by dept
    const byDept = new Map<string, typeof scan.agents>()
    for (const agent of scan.agents) {
      const list = byDept.get(agent.dept) ?? []
      list.push(agent)
      byDept.set(agent.dept, list)
    }

    for (const [dept, agents] of byDept) {
      const roleCounters: Record<string, number> = {}

      for (const agent of agents) {
        const absSkill = path.join(orgRoot, agent.skillPath)
        const raw = existsSync(absSkill) ? readFileSync(absSkill, 'utf-8') : ''
        const fmRole = parseFrontmatterRole(raw)
        const fmName = parseFrontmatterName(raw)
        const role = inferRole(agent.role, fmRole)
        const roleIdx = roleCounters[role] ?? 0
        roleCounters[role] = roleIdx + 1

        const agentId = `skill-seed-${dept}-${agent.role}`
        const agentName = fmName ?? titleCase(agent.role.replace(/-agent$/, '')) + ' Agent'
        const provider = pickProvider(role, roleIdx)
        const emoji = pickEmoji(role, roleIdx)
        const actsAsPlanning = (dept === 'ceo' && role === 'team_leader') ? 1 : 0

        db.prepare(`
          INSERT INTO agents (id, name, name_ko, department_id, role, acts_as_planning_leader, cli_provider, avatar_emoji)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            department_id = excluded.department_id,
            role = excluded.role,
            acts_as_planning_leader = excluded.acts_as_planning_leader,
            cli_provider = excluded.cli_provider,
            avatar_emoji = excluded.avatar_emoji
        `).run(agentId, agentName, agentName, dept, role, actsAsPlanning, provider, emoji)

        // Replace skills — always exactly one per seeded agent
        db.prepare('DELETE FROM agent_skills WHERE agent_id = ?').run(agentId)
        db.prepare(`
          INSERT INTO agent_skills (id, agent_id, skill_id, skill_label, skill_repo, proficiency_level)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(randomUUID(), agentId, agent.role, agentName, agent.skillRepo, PROFICIENCY[role] ?? 3)
      }
    }

    // 4. Upsert projects
    let projectCount = 0
    for (const projRelPath of scan.projects) {
      const projectSlug = projRelPath.replace('projects/', '')
      const projectPath = path.join(orgRoot, projRelPath)
      const existingProj = db.prepare("SELECT id FROM projects WHERE project_path = ?").get(projectPath) as { id: string } | undefined

      if (!existingProj) {
        db.prepare(`
          INSERT INTO projects (id, name, project_path, core_goal, status)
          VALUES (?, ?, ?, ?, ?)
        `).run(randomUUID(), titleCase(projectSlug), projectPath, '', 'active')
        projectCount++
      }
    }

    db.exec('PRAGMA foreign_keys = ON')

    return { success: true, departments: scan.departments.length, agents: scan.agents.length, projects: projectCount }
  } catch (err: any) {
    db.exec('PRAGMA foreign_keys = ON')
    return { success: false, departments: 0, agents: 0, projects: 0, error: err.message }
  }
}
```

- [ ] **Step 2: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add server/modules/org/initializer.ts
git commit -m "feat(onboarding): add org initializer service (syncs scan to SQLite)"
```

---

## Task 4: API Endpoints

**Files:**
- Modify: `server/modules/routes/org.ts`
- Modify: `server/modules/routes/org.test.ts`

- [ ] **Step 1: Add failing tests for new endpoints**

Open `server/modules/routes/org.test.ts`. The existing test DB setup in `makeTestDb()` needs `settings` and `agent_skills` tables. Update `makeTestDb()` to include them, then add tests for the 4 new endpoints.

Add these tables to `makeTestDb()`:
```typescript
function makeTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (id TEXT PRIMARY KEY, slug TEXT, name TEXT, name_ko TEXT DEFAULT '', name_ja TEXT DEFAULT '', name_zh TEXT DEFAULT '', icon TEXT, color TEXT, description TEXT DEFAULT '', prompt TEXT DEFAULT '', sort_order INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS agents (id TEXT PRIMARY KEY, name TEXT, name_ko TEXT DEFAULT '', role TEXT, status TEXT DEFAULT 'idle', department_id TEXT, acts_as_planning_leader INTEGER DEFAULT 0, cli_provider TEXT DEFAULT 'claude', avatar_emoji TEXT DEFAULT '🤖');
    CREATE TABLE IF NOT EXISTS agent_skills (id TEXT PRIMARY KEY, agent_id TEXT, skill_id TEXT, skill_label TEXT, skill_repo TEXT NOT NULL, proficiency_level INTEGER DEFAULT 3);
    CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT, project_path TEXT NOT NULL DEFAULT '', core_goal TEXT DEFAULT '', status TEXT DEFAULT 'active');
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, title TEXT, status TEXT, department_id TEXT, assigned_agent_id TEXT, created_at INTEGER, updated_at INTEGER);
  `)
  db.prepare("INSERT INTO departments VALUES ('d1','dev','Dev','개발','開発','开发','💻','#3b82f6','','',1)").run()
  db.prepare("INSERT INTO agents VALUES ('a1','Ada','Ada','senior','idle','d1',0,'claude','💡')").run()
  db.prepare("INSERT INTO tasks VALUES ('t1','Fix bug','in_progress','d1','a1',0,0)").run()
  return db
}
```

Then add tests after the existing describe blocks:
```typescript
describe('GET /api/org/status', () => {
  it('returns connected=false when org_root not set', async () => {
    const db = makeTestDb()
    const app = express()
    registerOrgRoutes({ app, db, broadcast: () => {} } as any)
    const res = await request(app).get('/api/org/status')
    expect(res.status).toBe(200)
    expect(res.body.connected).toBe(false)
  })

  it('returns connected=true when org_root is set', async () => {
    const db = makeTestDb()
    db.prepare("INSERT INTO settings (key, value) VALUES ('org_root', '/tmp/test-org')").run()
    db.prepare("INSERT INTO settings (key, value) VALUES ('org_name', 'Test Co')").run()
    const app = express()
    registerOrgRoutes({ app, db, broadcast: () => {} } as any)
    const res = await request(app).get('/api/org/status')
    expect(res.status).toBe(200)
    expect(res.body.connected).toBe(true)
    expect(res.body.orgName).toBe('Test Co')
  })
})

describe('POST /api/org/resync', () => {
  it('returns 400 when no org_root set', async () => {
    const db = makeTestDb()
    const app = express()
    app.use(express.json())
    registerOrgRoutes({ app, db, broadcast: () => {} } as any)
    const res = await request(app).post('/api/org/resync')
    expect(res.status).toBe(400)
  })
})
```

- [ ] **Step 2: Run to verify failures**

```bash
cd server && npx vitest run modules/routes/org.test.ts
```
Expected: existing tests pass, new tests FAIL — endpoints not found yet.

- [ ] **Step 3: Add 5 new endpoints to org.ts**

Open `server/modules/routes/org.ts`. Add these imports at the top:

```typescript
import { scanOrgRoot } from '../org/scanner.ts'
import { scaffoldOrgRoot } from '../org/scaffolder.ts'
import { initializeOrgRoot } from '../org/initializer.ts'
```

Add these 5 route handlers inside `registerOrgRoutes`, after the existing routes:

```typescript
  // GET /api/org/status — current org connection state
  app.get('/api/org/status', (_req, res) => {
    const orgRoot = (db.prepare("SELECT value FROM settings WHERE key = 'org_root'").get() as { value: string } | undefined)?.value ?? null
    if (!orgRoot) {
      res.json({ connected: false })
      return
    }
    const orgName = (db.prepare("SELECT value FROM settings WHERE key = 'org_name'").get() as { value: string } | undefined)?.value ?? ''
    const syncedAt = (db.prepare("SELECT value FROM settings WHERE key = 'org_synced_at'").get() as { value: string } | undefined)?.value ?? null
    const deptCount = (db.prepare("SELECT COUNT(*) AS c FROM departments").get() as { c: number }).c
    const agentCount = (db.prepare("SELECT COUNT(*) AS c FROM agents").get() as { c: number }).c
    res.json({ connected: true, orgRoot, orgName, syncedAt, departments: deptCount, agents: agentCount })
  })

  // POST /api/org/scan — scan a local path without writing anything
  app.post('/api/org/scan', async (req, res) => {
    const { path: orgPath } = (req as any).body ?? {}
    if (!orgPath || typeof orgPath !== 'string') {
      res.status(400).json({ error: 'path is required' })
      return
    }
    try {
      const result = await scanOrgRoot(orgPath)
      res.json(result)
    } catch (err: any) {
      res.status(500).json({ error: err.message })
    }
  })

  // POST /api/org/scaffold — create missing structure in an empty folder
  app.post('/api/org/scaffold', async (req, res) => {
    const { path: orgPath } = (req as any).body ?? {}
    if (!orgPath || typeof orgPath !== 'string') {
      res.status(400).json({ error: 'path is required' })
      return
    }
    try {
      const result = await scaffoldOrgRoot(orgPath)
      res.json(result)
    } catch (err: any) {
      res.status(500).json({ error: err.message })
    }
  })

  // POST /api/org/initialize — sync scanned folder into SQLite
  app.post('/api/org/initialize', async (req, res) => {
    const { path: orgPath } = (req as any).body ?? {}
    if (!orgPath || typeof orgPath !== 'string') {
      res.status(400).json({ error: 'path is required' })
      return
    }
    try {
      const result = await initializeOrgRoot(orgPath, db)
      if (result.success) {
        const { broadcast } = ctx as any
        if (typeof broadcast === 'function') {
          broadcast('org_initialized', { orgName: result, departments: result.departments, agents: result.agents })
        }
      }
      res.json(result)
    } catch (err: any) {
      res.status(500).json({ error: err.message })
    }
  })

  // POST /api/org/resync — re-run initialize on current org_root
  app.post('/api/org/resync', async (_req, res) => {
    const orgRoot = (db.prepare("SELECT value FROM settings WHERE key = 'org_root'").get() as { value: string } | undefined)?.value
    if (!orgRoot) {
      res.status(400).json({ error: 'No org_root configured. Run /api/org/initialize first.' })
      return
    }
    try {
      const result = await initializeOrgRoot(orgRoot, db)
      if (result.success) {
        const { broadcast } = ctx as any
        if (typeof broadcast === 'function') {
          broadcast('org_resynced', { syncedAt: new Date().toISOString() })
        }
      }
      res.json(result)
    } catch (err: any) {
      res.status(500).json({ error: err.message })
    }
  })
```

- [ ] **Step 4: Run all org tests**

```bash
cd server && npx vitest run modules/routes/org.test.ts
```
Expected: All tests pass.

- [ ] **Step 5: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 6: Commit**

```bash
git add server/modules/routes/org.ts server/modules/routes/org.test.ts
git commit -m "feat(onboarding): add scan/scaffold/initialize/status/resync API endpoints"
```

---

## Task 5: Global Knowledge Injection

**Files:**
- Modify: `server/modules/workflow/core/prompt-enrichment-tools.ts`

- [ ] **Step 1: Add org knowledge block before existing blocks**

Open `server/modules/workflow/core/prompt-enrichment-tools.ts`.

Add `readdirSync` to the `node:fs` import:
```typescript
import fs from 'node:fs'
```
(already imported — just ensure `readdirSync` is accessible via `fs.readdirSync`)

Inside `getEnrichedContext()`, before the existing `// 1. Fetch relevant memories` comment, add a new block:

```typescript
    // 0. Org global knowledge (knowledge/*.md files from org_root)
    let orgKnowledgeBlock = ''
    try {
      const orgRoot = (db.prepare("SELECT value FROM settings WHERE key = 'org_root'").get() as { value: string } | undefined)?.value
      const globalPrompt = (db.prepare("SELECT value FROM settings WHERE key = 'org_global_prompt'").get() as { value: string } | undefined)?.value

      const parts: string[] = []

      if (globalPrompt) {
        parts.push(globalPrompt)
      }

      if (orgRoot) {
        const knowledgeDir = path.join(orgRoot, 'knowledge')
        if (fs.existsSync(knowledgeDir)) {
          const mdFiles = fs.readdirSync(knowledgeDir)
            .filter(f => f.endsWith('.md'))
            .sort()
          for (const f of mdFiles) {
            const content = fs.readFileSync(path.join(knowledgeDir, f), 'utf-8').trim()
            if (content) parts.push(content)
          }
        }
      }

      if (parts.length > 0) {
        orgKnowledgeBlock = '[Org Knowledge]\n' + parts.join('\n\n---\n\n')
      }
    } catch (err) {
      // Non-fatal — org knowledge is a best-effort enrichment
    }
```

Then update the final combine line at the bottom of `getEnrichedContext()`:

```typescript
    // Before (existing):
    return [skillBlock, patternsBlock, memoryBlock, ledgerBlock, convCtx].filter(Boolean).join('\n\n')

    // After:
    return [orgKnowledgeBlock, skillBlock, patternsBlock, memoryBlock, ledgerBlock, convCtx].filter(Boolean).join('\n\n')
```

- [ ] **Step 2: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add server/modules/workflow/core/prompt-enrichment-tools.ts
git commit -m "feat(onboarding): inject org global_prompt and knowledge/*.md into all agent prompts"
```

---

## Task 6: Context Doc Auto-Resync Hook

**Files:**
- Modify: `server/modules/workflow/orchestration/run-complete-handler.ts`

- [ ] **Step 1: Add resync call on task completion**

Open `server/modules/workflow/orchestration/run-complete-handler.ts`.

Find the `handleTaskRunComplete` function. Near the end, after the task status is set to `done` and `broadcast('task_update', ...)` is called, add:

```typescript
    // Auto-resync org knowledge when a task completes (picks up SKILL.md/knowledge file changes)
    try {
      const orgRoot = (db.prepare("SELECT value FROM settings WHERE key = 'org_root'").get() as { value: string } | undefined)?.value
      if (orgRoot) {
        // Import is deferred to avoid circular dependency at module load time
        import('../../org/initializer.js').then(({ initializeOrgRoot }) => {
          initializeOrgRoot(orgRoot, db).catch(() => {/* non-fatal */})
        })
      }
    } catch { /* non-fatal */ }
```

Note: Use `.js` extension in the import path (ESM convention in this codebase — check other dynamic imports for exact pattern).

- [ ] **Step 2: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add server/modules/workflow/orchestration/run-complete-handler.ts
git commit -m "feat(onboarding): auto-resync org on task completion to pick up SKILL.md changes"
```

---

## Task 7: WebSocket Event Types

**Files:**
- Modify: `src/types/index.ts`

- [ ] **Step 1: Add new event types to WSEventType union**

Open `src/types/index.ts`. Find the `WSEventType` union (currently at line 304). It ends with `| "org_action"`. Add two new entries:

```typescript
// Before (current end of WSEventType):
  | "org_action"

// After:
  | "org_action"
  | "org_initialized"
  | "org_resynced"
```

- [ ] **Step 2: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/types/index.ts
git commit -m "feat(onboarding): add org_initialized and org_resynced WebSocket event types"
```

---

## Task 8: Frontend API Client

**Files:**
- Create: `src/api/org.ts`

- [ ] **Step 1: Create org.ts API client**

Create `src/api/org.ts`:

```typescript
import { post, request } from './core'

export interface OrgStatus {
  connected: boolean
  orgRoot?: string
  orgName?: string
  syncedAt?: string
  departments?: number
  agents?: number
  knowledgeFiles?: number
}

export interface ScanResult {
  isValid: boolean
  orgJson: { name: string; tagline?: string; global_prompt?: string } | null
  departments: Array<{ slug: string; name: string; agentCount: number; hasDeptJson: boolean }>
  agents: Array<{ dept: string; role: string; skillPath: string }>
  knowledgeFiles: string[]
  projects: string[]
  missingRequired: string[]
  warnings: string[]
}

export interface ScaffoldResult {
  success: boolean
  created: string[]
  skipped: string[]
  error?: string
}

export interface InitResult {
  success: boolean
  departments: number
  agents: number
  projects: number
  error?: string
}

export async function getOrgStatus(): Promise<OrgStatus> {
  return request<OrgStatus>('/api/org/status')
}

export async function scanOrg(path: string): Promise<ScanResult> {
  return post<ScanResult>('/api/org/scan', { path })
}

export async function scaffoldOrg(path: string): Promise<ScaffoldResult> {
  return post<ScaffoldResult>('/api/org/scaffold', { path })
}

export async function initializeOrg(path: string): Promise<InitResult> {
  return post<InitResult>('/api/org/initialize', { path })
}

export async function resyncOrg(): Promise<InitResult> {
  return post<InitResult>('/api/org/resync', {})
}
```

- [ ] **Step 2: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/api/org.ts
git commit -m "feat(onboarding): add org API client (scan/scaffold/initialize/resync/status)"
```

---

## Task 9: OnboardingWizard Component

**Files:**
- Create: `src/components/org/OnboardingWizard.tsx`

- [ ] **Step 1: Create OnboardingWizard.tsx**

Create `src/components/org/OnboardingWizard.tsx`:

```tsx
import { useState } from 'react'
import { FolderOpen, Search, Wrench, Plug, CheckCircle2, AlertTriangle, Info, ChevronRight, Loader2, RefreshCw } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/Dialog'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
import { ScrollArea } from '../ui/ScrollArea'
import * as orgApi from '../../api/org'
import type { ScanResult } from '../../api/org'

type Step = 'connect' | 'review' | 'scaffold' | 'initialize'

interface Props {
  open: boolean
  onConnected: () => void
}

export function OnboardingWizard({ open, onConnected }: Props) {
  const [step, setStep] = useState<Step>('connect')
  const [orgPath, setOrgPath] = useState('')
  const [scanning, setScanning] = useState(false)
  const [scaffolding, setScaffolding] = useState(false)
  const [initializing, setInitializing] = useState(false)
  const [scanResult, setScanResult] = useState<ScanResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [scaffoldDone, setScaffoldDone] = useState(false)

  async function handleScan() {
    if (!orgPath.trim()) return
    setScanning(true)
    setError(null)
    try {
      const r = await orgApi.scanOrg(orgPath.trim())
      setScanResult(r)
      setStep('review')
    } catch (e: any) {
      setError(e.message)
    } finally {
      setScanning(false)
    }
  }

  async function handleScaffold() {
    setScaffolding(true)
    setError(null)
    try {
      const r = await orgApi.scaffoldOrg(orgPath.trim())
      if (r.success) {
        setScaffoldDone(true)
        // Re-scan to update review with new files
        const re = await orgApi.scanOrg(orgPath.trim())
        setScanResult(re)
        setStep('review')
      } else {
        setError(r.error ?? 'Scaffold failed')
      }
    } catch (e: any) {
      setError(e.message)
    } finally {
      setScaffolding(false)
    }
  }

  async function handleInitialize() {
    setInitializing(true)
    setError(null)
    try {
      const r = await orgApi.initializeOrg(orgPath.trim())
      if (r.success) {
        onConnected()
      } else {
        setError(r.error ?? 'Initialization failed')
      }
    } catch (e: any) {
      setError(e.message)
    } finally {
      setInitializing(false)
    }
  }

  const needsScaffold = !!(scanResult && !scanResult.isValid)
  const canInitialize = !!(scanResult?.isValid)

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent showClose={false} className="max-w-2xl max-h-[85vh] flex flex-col">
        {/* Step indicator */}
        <DialogHeader>
          <div className="flex items-center gap-3 mb-1">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">
              <Plug className="w-5 h-5 text-primary" />
            </div>
            <div>
              <DialogTitle>Connect Organization Folder</DialogTitle>
              <p className="text-xs text-muted-foreground mt-0.5">Link a local folder to AION as your org structure</p>
            </div>
          </div>

          {/* Step dots */}
          <div className="flex items-center gap-2 mt-3">
            {(['connect', 'review', 'initialize'] as const).map((s, i) => {
              const done = (step === 'review' && i === 0) || (step === 'initialize' && i <= 1)
              const active = step === s || (step === 'scaffold' && s === 'review')
              return (
                <div key={s} className="flex items-center gap-2">
                  <div className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-black border-2 transition-all ${
                    done ? 'bg-primary/20 border-primary/40 text-primary'
                    : active ? 'bg-primary border-primary text-white'
                    : 'bg-muted border-border text-muted-foreground'
                  }`}>
                    {done ? <CheckCircle2 className="w-3 h-3" /> : i + 1}
                  </div>
                  <span className={`text-[10px] font-semibold uppercase tracking-wider ${active ? 'text-foreground' : 'text-muted-foreground'}`}>
                    {s === 'connect' ? 'Connect' : s === 'review' ? 'Review' : 'Initialize'}
                  </span>
                  {i < 2 && <ChevronRight className="w-3 h-3 text-muted-foreground/40" />}
                </div>
              )
            })}
          </div>
        </DialogHeader>

        <ScrollArea className="flex-1 mt-4">
          {/* Step 1: Connect */}
          {step === 'connect' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-muted/40 border border-border text-sm text-foreground/80 space-y-2">
                <div className="flex gap-2">
                  <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <p>Paste the absolute path to a folder containing your org's <code className="font-mono text-xs bg-muted px-1 rounded">.agents/skills/</code> directory. AION will scan for departments, agents, and knowledge docs.</p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Organization Root Path</label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <FolderOpen className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
                    <input
                      type="text"
                      value={orgPath}
                      onChange={e => setOrgPath(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') handleScan() }}
                      placeholder="/Users/you/my-org"
                      className="w-full pl-9 pr-3 h-10 rounded-xl border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                  <Button onClick={handleScan} disabled={!orgPath.trim() || scanning} size="md">
                    {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    {scanning ? 'Scanning...' : 'Scan'}
                  </Button>
                </div>
              </div>

              {error && (
                <div className="flex gap-2 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  {error}
                </div>
              )}
            </div>
          )}

          {/* Step 2: Review + optional Scaffold */}
          {(step === 'review' || step === 'scaffold') && scanResult && (
            <div className="space-y-4">
              {/* Validity status */}
              <div className={`flex items-center gap-3 p-3 rounded-xl border ${
                scanResult.isValid
                  ? 'bg-primary/10 border-primary/20 text-primary'
                  : 'bg-amber-500/10 border-amber-500/20 text-amber-500'
              }`}>
                {scanResult.isValid
                  ? <CheckCircle2 className="w-5 h-5 shrink-0" />
                  : <AlertTriangle className="w-5 h-5 shrink-0" />
                }
                <span className="text-sm font-bold">
                  {scanResult.isValid
                    ? `Valid AION org detected${scaffoldDone ? ' (scaffolded)' : ''}`
                    : `Structure incomplete — ${scanResult.missingRequired.length} required item(s) missing`
                  }
                </span>
              </div>

              {/* Discovery report */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-muted/40 border border-border">
                  <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground mb-1">Departments</div>
                  <div className="text-2xl font-black text-foreground">{scanResult.departments.length}</div>
                  {scanResult.departments.slice(0, 4).map(d => (
                    <div key={d.slug} className="text-xs text-muted-foreground">{d.name} ({d.agentCount} agent{d.agentCount !== 1 ? 's' : ''})</div>
                  ))}
                </div>
                <div className="p-3 rounded-xl bg-muted/40 border border-border">
                  <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground mb-1">Agents</div>
                  <div className="text-2xl font-black text-foreground">{scanResult.agents.length}</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {scanResult.knowledgeFiles.length} knowledge file{scanResult.knowledgeFiles.length !== 1 ? 's' : ''}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {scanResult.projects.length} project folder{scanResult.projects.length !== 1 ? 's' : ''}
                  </div>
                </div>
              </div>

              {/* Warnings */}
              {scanResult.warnings.length > 0 && (
                <div className="space-y-1">
                  {scanResult.warnings.map((w, i) => (
                    <div key={i} className="flex gap-2 text-xs text-amber-500">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      {w}
                    </div>
                  ))}
                </div>
              )}

              {/* Scaffold CTA */}
              {needsScaffold && !scaffoldDone && (
                <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-3">
                  <p className="text-sm text-foreground/80">
                    Your folder is missing required AION structure. Scaffold will create the standard template files without touching existing files.
                  </p>
                  <Button onClick={handleScaffold} disabled={scaffolding} variant="outline" size="sm">
                    {scaffolding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wrench className="w-4 h-4" />}
                    {scaffolding ? 'Scaffolding...' : 'Create Standard Structure'}
                  </Button>
                </div>
              )}

              {error && (
                <div className="flex gap-2 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  {error}
                </div>
              )}
            </div>
          )}
        </ScrollArea>

        {/* Footer actions */}
        <div className="flex items-center justify-between mt-4 pt-4 border-t border-border">
          {step !== 'connect' ? (
            <Button variant="ghost" size="sm" onClick={() => { setStep('connect'); setScanResult(null); setError(null) }}>
              ← Back
            </Button>
          ) : <div />}

          <div className="flex gap-2">
            {(step === 'review' || step === 'scaffold') && canInitialize && (
              <Button onClick={handleInitialize} disabled={initializing} size="md">
                {initializing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plug className="w-4 h-4" />}
                {initializing ? 'Connecting...' : 'Connect to AION'}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
```

- [ ] **Step 2: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/org/OnboardingWizard.tsx
git commit -m "feat(onboarding): add OnboardingWizard 4-step component"
```

---

## Task 10: Layout Integration

**Files:**
- Modify: `src/app/AppMainLayout.tsx`

- [ ] **Step 1: Wire wizard to show when org not connected**

Open `src/app/AppMainLayout.tsx`. Add these imports:
```tsx
import { useEffect, useState } from 'react'
import { OnboardingWizard } from '../components/org/OnboardingWizard'
import { getOrgStatus } from '../api/org'
```

Inside the `AppMainLayout` component, add state and effect:
```tsx
const [showOnboarding, setShowOnboarding] = useState(false)
const [orgChecked, setOrgChecked] = useState(false)

useEffect(() => {
  getOrgStatus().then(status => {
    if (!status.connected) setShowOnboarding(true)
    setOrgChecked(true)
  }).catch(() => setOrgChecked(true)) // if server not up yet, don't block UI
}, [])
```

At the end of the `AppMainLayout` return, before the closing tag, add:
```tsx
{orgChecked && (
  <OnboardingWizard
    open={showOnboarding}
    onConnected={() => setShowOnboarding(false)}
  />
)}
```

- [ ] **Step 2: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/app/AppMainLayout.tsx
git commit -m "feat(onboarding): show OnboardingWizard on launch when org not connected"
```

---

## Task 11: OrgGuidePanel Live Sync Status

**Files:**
- Modify: `src/components/OrgGuidePanel.tsx`

- [ ] **Step 1: Rewrite OrgGuidePanel with live sync display**

Open `src/components/OrgGuidePanel.tsx`. Replace its content:

```tsx
// src/components/OrgGuidePanel.tsx
import { useEffect, useState, useCallback } from 'react'
import { Wifi, WifiOff, RefreshCw, FolderOpen, Building2, Users, BookOpen, Loader2, Clock } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from './ui/Card'
import { Badge } from './ui/Badge'
import { Button } from './ui/Button'
import { OnboardingWizard } from './org/OnboardingWizard'
import { getOrgStatus, resyncOrg } from '../api/org'
import type { OrgStatus } from '../api/org'

export function OrgGuidePanel() {
  const [status, setStatus] = useState<OrgStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [resyncing, setResyncing] = useState(false)
  const [showWizard, setShowWizard] = useState(false)

  const loadStatus = useCallback(async () => {
    try {
      const s = await getOrgStatus()
      setStatus(s)
    } catch {
      setStatus({ connected: false })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadStatus() }, [loadStatus])

  async function handleResync() {
    setResyncing(true)
    try {
      await resyncOrg()
      await loadStatus()
    } finally {
      setResyncing(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-40">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="p-4 space-y-4">
      {/* Connection status card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {status?.connected
                ? <Wifi className="w-5 h-5 text-primary" />
                : <WifiOff className="w-5 h-5 text-muted-foreground" />
              }
              <div>
                <CardTitle className="text-sm">
                  {status?.connected ? status.orgName ?? 'Connected' : 'Not Connected'}
                </CardTitle>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {status?.connected
                    ? status.orgRoot
                    : 'No organization folder linked'
                  }
                </p>
              </div>
            </div>
            <Badge variant={status?.connected ? 'primary' : 'secondary'}>
              {status?.connected ? 'Live' : 'Offline'}
            </Badge>
          </div>
        </CardHeader>

        {status?.connected && (
          <CardContent>
            {/* Stats */}
            <div className="grid grid-cols-3 gap-3 mb-4">
              <div className="flex flex-col items-center p-2 rounded-lg bg-muted/40">
                <Building2 className="w-4 h-4 text-primary mb-1" />
                <span className="text-lg font-black text-foreground">{status.departments ?? 0}</span>
                <span className="text-[10px] text-muted-foreground">Depts</span>
              </div>
              <div className="flex flex-col items-center p-2 rounded-lg bg-muted/40">
                <Users className="w-4 h-4 text-primary mb-1" />
                <span className="text-lg font-black text-foreground">{status.agents ?? 0}</span>
                <span className="text-[10px] text-muted-foreground">Agents</span>
              </div>
              <div className="flex flex-col items-center p-2 rounded-lg bg-muted/40">
                <BookOpen className="w-4 h-4 text-primary mb-1" />
                <span className="text-lg font-black text-foreground">{status.knowledgeFiles ?? 0}</span>
                <span className="text-[10px] text-muted-foreground">Docs</span>
              </div>
            </div>

            {/* Last synced */}
            {status.syncedAt && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
                <Clock className="w-3.5 h-3.5" />
                Last synced: {new Date(status.syncedAt).toLocaleString()}
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleResync}
                disabled={resyncing}
                className="flex-1"
              >
                {resyncing
                  ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  : <RefreshCw className="w-3.5 h-3.5" />
                }
                {resyncing ? 'Syncing...' : 'Re-Sync'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowWizard(true)}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Change
              </Button>
            </div>
          </CardContent>
        )}

        {!status?.connected && (
          <CardContent>
            <Button onClick={() => setShowWizard(true)} variant="primary" size="sm" className="w-full">
              <FolderOpen className="w-4 h-4" />
              Connect Organization Folder
            </Button>
          </CardContent>
        )}
      </Card>

      {/* Wizard */}
      <OnboardingWizard
        open={showWizard}
        onConnected={() => { setShowWizard(false); loadStatus() }}
      />
    </div>
  )
}
```

- [ ] **Step 2: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/OrgGuidePanel.tsx
git commit -m "feat(onboarding): rewrite OrgGuidePanel with live sync status, stats, and resync button"
```

---

## Task 12: End-to-End Verification

- [ ] **Step 1: Run all server tests**

```bash
cd server && npx vitest run
```
Expected: All tests pass including new scanner + scaffolder + org route tests.

- [ ] **Step 2: Full TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: Zero errors.

- [ ] **Step 3: Smoke test in dev**

```bash
pnpm dev
```

Manual verification checklist:

| Check | Expected |
|---|---|
| Launch AION with empty org | OnboardingWizard appears automatically |
| Enter valid path with `.agents/skills/` | Scan returns departments + agents |
| Enter empty path | Scan reports missing `.agents/skills/`, scaffold button appears |
| Click scaffold | Creates standard template files, re-scan shows valid |
| Click "Connect to AION" | Departments + agents appear in Agents view, wizard closes |
| Open Org Guide view | Shows connected status, org name, dept/agent counts, last-synced time |
| Click Re-Sync | Updates syncedAt timestamp |
| Click Change | Re-opens wizard |
| Run a task to completion | Server log shows auto-resync attempt |
| Check agent task prompt | Contains `[Org Knowledge]` block if `knowledge/*.md` files exist |

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "feat(onboarding): complete org onboarding system — scanner, scaffolder, initializer, wizard, live sync"
```

---

## Self-Review

**Spec coverage:**
- ✅ Corrected hierarchy (`.agents/skills/` convention) — Tasks 1, 2, 3
- ✅ `.aion/org.json` scan + settings sync — Task 1, 3
- ✅ `dept.json` optional override support — Task 1, 3
- ✅ `/api/org/scan` — Task 4
- ✅ `/api/org/scaffold` — Task 4
- ✅ `/api/org/initialize` — Task 4
- ✅ `/api/org/status` — Task 4
- ✅ `/api/org/resync` — Task 4
- ✅ `[Org Knowledge]` block in agent prompts — Task 5
- ✅ `global_prompt` injection — Task 5
- ✅ Auto-resync on task completion — Task 6
- ✅ `org_initialized` + `org_resynced` WS events — Task 7
- ✅ Frontend API client — Task 8
- ✅ OnboardingWizard 4-step UI — Task 9
- ✅ Auto-show wizard on launch — Task 10
- ✅ OrgGuidePanel live sync — Task 11

**Not in scope (future):**
- `fs.watch` for knowledge file hot-reload (spec §7.3 "Optional Phase 2")
- Org root display in Settings tab (add to `conductor/aion-onboarding-plan.md` Phase 2)
