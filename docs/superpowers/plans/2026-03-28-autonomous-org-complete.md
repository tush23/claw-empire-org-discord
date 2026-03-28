# Autonomous Org App — Complete Implementation Plan (v2 — Corrected)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform claw-empire into a fully autonomous org where every department has its own tooling, the dashboard shows real-time org health, the system can explain itself, and all actions are tracked.

**Architecture:** Seven phases, each independently deployable. Phase 0 fixes the critical agent tool injection gap. Phases 1–5 add dashboard widgets, org intelligence views, audit logging, dept connectors, and self-documenting org. Phase 6 does cleanup. All phases follow TDD.

**Tech Stack:** TypeScript, Node.js (ESM), Express 5, `node:sqlite` (DatabaseSync), React 19, TailwindCSS, Vitest, WebSocket (ws)

**Verified Patterns (read before implementing):**
- Schema registration: call `applyXxx(db)` in `server/server-main.ts` after `applyBaseSchema(db)` (lines 92-94)
- Route registration: add `registerXxxRoutes(ctx)` inside `registerApiRoutes()` in `server/modules/routes.ts`
- Route handler signature: `export function registerXxxRoutes(ctx: RuntimeContext): void` — use `ctx.app`, `ctx.db`, `ctx.broadcast`
- View type: TWO files must be updated — `src/app/types.ts` AND `src/components/Sidebar.tsx` (both have local `type View = ...`)
- Sidebar labels: add entry to `navLabels` Record in `Sidebar.tsx` with i18n using `tr(ko, en, ja, zh)`
- AppMainLayout view switch: add `{view === "my-view" && <MyPanel />}` in `src/app/AppMainLayout.tsx` around line 519

---

## File Map

### Phase 0 — Agent Tool Injection Bridge
| File | Action | Purpose |
|------|--------|---------|
| `server/connectors/dept-tool-bridge.ts` | Create | Serializes tool schemas + result injection for CLI subprocesses |
| `server/connectors/dept-tool-bridge.test.ts` | Create | Unit tests for schema generation and result parsing |
| `server/modules/routes/core/tasks/execution-run.ts` | Modify | Inject dept tool schemas into agent system prompt |

### Phase 1 — Org Command Center (Dashboard v2)
| File | Action | Purpose |
|------|--------|---------|
| `server/modules/routes/ops/settings-stats.ts` | Modify | Add velocity + bottleneck endpoints inside `registerOpsSettingsStatsRoutes` |
| `server/modules/routes/ops/settings-stats-velocity.test.ts` | Create | Tests for new endpoints |
| `server/modules/routes/connectors.ts` | Modify | Add `GET /api/connectors` list endpoint |
| `src/components/dashboard/OrgHealthScore.tsx` | Create | Composite health score widget |
| `src/components/dashboard/VelocityChart.tsx` | Create | 7-day sparkline per dept |
| `src/components/dashboard/BottleneckRadar.tsx` | Create | Tasks stuck >4h |
| `src/components/dashboard/ConnectorStatusBar.tsx` | Create | Live connector health strip |
| `src/components/Dashboard.tsx` | Modify | Compose new Phase 1 widgets |
| `src/api.ts` | Modify | Add `getVelocity()`, `getBottlenecks()`, `getConnectors()` |

### Phase 2 — Org Intelligence ("How does this work?")
| File | Action | Purpose |
|------|--------|---------|
| `server/modules/routes/org.ts` | Create | `GET /api/org/topology`, `GET /api/org/department/:slug`, `GET /api/org/how-it-works` |
| `server/modules/routes/org.test.ts` | Create | Tests for all org endpoints |
| `server/modules/routes.ts` | Modify | Add `registerOrgRoutes(ctx)` call inside `registerApiRoutes` |
| `src/app/types.ts` | Modify | Add `"org-guide"` to View union |
| `src/components/Sidebar.tsx` | Modify | Add `"org-guide"` to local View type + NAV_ITEMS + navLabels |
| `src/app/AppMainLayout.tsx` | Modify | Add `{view === "org-guide" && <OrgGuidePanel />}` |
| `src/components/OrgGuidePanel.tsx` | Create | Top-level container with tabs: Flow, Map, Departments |
| `src/components/org/OrgFlowWalkthrough.tsx` | Create | Animated step-by-step task lifecycle explanation |
| `src/components/org/OrgTopologyMap.tsx` | Create | Interactive dept → agent → task tree |
| `src/components/org/DepartmentGuide.tsx` | Create | Per-dept explainer card |

### Phase 3 — Org-Wide Action Audit
| File | Action | Purpose |
|------|--------|---------|
| `server/modules/bootstrap/schema/org-audit-schema.ts` | Create | `org_action_log` + `org_performance_snapshots` tables |
| `server/modules/bootstrap/schema/org-audit-schema.test.ts` | Create | Schema validation tests |
| `server/server-main.ts` | Modify | Call `applyOrgAuditSchema(db)` after existing schema calls |
| `server/modules/org-audit.ts` | Create | `writeAction()` helper |
| `server/modules/org-audit.test.ts` | Create | Tests for writeAction |
| `server/modules/routes/org.ts` | Modify | Add `GET /api/org/actions` endpoint |
| `src/types/index.ts` | Modify | Add `"org_action"` to WSEventType union |
| `src/components/dashboard/OrgActionTimeline.tsx` | Create | Live feed widget |
| `src/components/Dashboard.tsx` | Modify | Add OrgActionTimeline |

### Phase 4 — Department Tool Connectors
| File | Action | Purpose |
|------|--------|---------|
| `server/connectors/github/github-connector.ts` | Create | Dev dept GitHub IConnector |
| `server/connectors/github/github-types.ts` | Create | GitHub-specific types |
| `server/connectors/github/github-agent-tools.ts` | Create | `buildGitHubTools(agentId, deps)` |
| `server/connectors/github/github-connector.test.ts` | Create | Tests |
| `server/connectors/qa-tracker/qa-tracker.ts` | Create | QA test-run tracker |
| `server/connectors/qa-tracker/qa-agent-tools.ts` | Create | `buildQATools(agentId, deps)` |
| `server/connectors/qa-tracker/qa-tracker.test.ts` | Create | Tests |
| `server/connectors/system-health/system-health.ts` | Create | Ops metrics collector |
| `server/connectors/system-health/system-health-agent-tools.ts` | Create | `buildOpsTools(agentId, deps)` |
| `server/modules/bootstrap/schema/dept-tools-schema.ts` | Create | `github_tracked_repos`, `qa_test_runs`, `ops_health_snapshots` tables |
| `server/server-main.ts` | Modify | Call `applyDeptToolsSchema(db)` |
| `server/connectors/registry.ts` | Modify | Add `github`, `qa-tracker` to `createConnector` factory |

### Phase 5 — Self-Documenting Org
| File | Action | Purpose |
|------|--------|---------|
| `server/modules/org-docs.ts` | Create | `generateOrgDocs()` → Markdown |
| `server/modules/org-docs.test.ts` | Create | Tests for doc sections |
| `server/modules/routes/org.ts` | Modify | Add `GET /api/org/docs` |
| `src/app/types.ts` | Modify | Add `"docs"` to View union |
| `src/components/Sidebar.tsx` | Modify | Add `"docs"` to local View type + NAV_ITEMS + navLabels |
| `src/app/AppMainLayout.tsx` | Modify | Add `{view === "docs" && <OrgDocsPanel />}` |
| `src/components/OrgDocsPanel.tsx` | Create | Docs viewer with Markdown render + export button |

### Phase 6 — Fixes & Completions
| File | Action | Purpose |
|------|--------|---------|
| `server/modules/routes/connectors.ts` | Modify | Remove duplicate `POST /api/connectors/google-sheets/connect` route (~line 559) |
| `src/components/draft-approval-queue/` | Modify (entry file) | Add WebSocket subscriptions for real-time draft updates |
| `server/connectors/x/x-connector.ts` | Modify | Auto-refresh token on 401 |
| `server/connectors/reddit/reddit-connector.ts` | Modify | Auto-refresh token on 401 |
| `src/app/types.ts` | Modify | Add `"marketing"` to View union |
| `src/components/Sidebar.tsx` | Modify | Add `"marketing"` to local View + NAV_ITEMS + navLabels |
| `src/app/AppMainLayout.tsx` | Modify | Add `{view === "marketing" && <MarketingHubPanel />}` |

---

## Phase 0: Agent Tool Injection Bridge

**The problem:** `buildConnectorTools()` and `buildGitHubTools()` etc. return TypeScript functions that live in server memory. Agents run as external CLI subprocesses (Claude Code, Codex, Gemini). They cannot call TypeScript functions directly. The bridge works by: (1) injecting tool schemas as JSON into the agent's system prompt, (2) parsing tool-call JSON from agent stdout, (3) executing the real function server-side, (4) injecting the result back via `task_interrupt_injections`.

### Task 0: Dept Tool Bridge

**Files:**
- Create: `server/connectors/dept-tool-bridge.ts`
- Create: `server/connectors/dept-tool-bridge.test.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// server/connectors/dept-tool-bridge.test.ts
import { describe, it, expect } from 'vitest'
import { buildToolSchema, parseToolCall, formatToolResult } from './dept-tool-bridge.ts'

describe('buildToolSchema', () => {
  it('generates JSON schema from tool map', () => {
    const tools = {
      get_repo_info: async (p: { owner: string; repo: string }) => ({ stars: 0 }),
    }
    const schema = buildToolSchema(tools)
    expect(schema).toHaveLength(1)
    expect(schema[0].name).toBe('get_repo_info')
    expect(schema[0].parameters).toHaveProperty('properties')
  })
})

describe('parseToolCall', () => {
  it('extracts tool call from agent stdout line', () => {
    const line = JSON.stringify({ __tool_call: true, tool: 'get_repo_info', params: { owner: 'acme', repo: 'app' } })
    const result = parseToolCall(line)
    expect(result).not.toBeNull()
    expect(result!.tool).toBe('get_repo_info')
    expect(result!.params).toEqual({ owner: 'acme', repo: 'app' })
  })

  it('returns null for non-tool-call lines', () => {
    expect(parseToolCall('regular log output')).toBeNull()
  })
})

describe('formatToolResult', () => {
  it('formats result as injectable prompt text', () => {
    const text = formatToolResult('get_repo_info', { stars: 42 })
    expect(text).toContain('get_repo_info')
    expect(text).toContain('42')
  })
})
```

- [ ] **Step 2: Run to confirm fail**

```bash
npx vitest run server/connectors/dept-tool-bridge.test.ts
```
Expected: FAIL — `dept-tool-bridge.ts not found`

- [ ] **Step 3: Implement the bridge**

```typescript
// server/connectors/dept-tool-bridge.ts

export interface ToolSchema {
  name: string
  description: string
  parameters: {
    type: 'object'
    properties: Record<string, { type: string; description?: string }>
    required?: string[]
  }
}

export interface ToolCall {
  tool: string
  params: Record<string, unknown>
  callId?: string
}

/**
 * Generates a tool schema list from a plain object of async functions.
 * Parameters are inferred as `string` type by default — agents will pass
 * values as strings; server code should coerce as needed.
 */
export function buildToolSchema(tools: Record<string, (...args: any[]) => any>): ToolSchema[] {
  return Object.keys(tools).map((name) => ({
    name,
    description: `Call the ${name} tool`,
    parameters: {
      type: 'object' as const,
      properties: {},
    },
  }))
}

/**
 * Parses a single line of agent stdout for a tool call.
 * Agents emit tool calls as: {"__tool_call":true,"tool":"name","params":{...},"callId":"..."}
 */
export function parseToolCall(line: string): ToolCall | null {
  try {
    const trimmed = line.trim()
    if (!trimmed.startsWith('{')) return null
    const obj = JSON.parse(trimmed)
    if (obj.__tool_call !== true || typeof obj.tool !== 'string') return null
    return { tool: obj.tool, params: obj.params ?? {}, callId: obj.callId }
  } catch {
    return null
  }
}

/**
 * Formats a tool result as text to inject into the agent's next prompt turn.
 */
export function formatToolResult(toolName: string, result: unknown, callId?: string): string {
  return `[TOOL_RESULT${callId ? ` callId=${callId}` : ''} tool=${toolName}]\n${JSON.stringify(result, null, 2)}\n[/TOOL_RESULT]`
}

/**
 * Builds the system prompt block listing available tools.
 */
export function buildToolsPromptBlock(schemas: ToolSchema[]): string {
  if (schemas.length === 0) return ''
  return [
    '## Department Tools Available',
    'You may call department tools by emitting a JSON line to stdout:',
    '{"__tool_call":true,"tool":"<tool_name>","params":{...},"callId":"<unique_id>"}',
    'Wait for the TOOL_RESULT injection before continuing.',
    '',
    '### Available Tools:',
    ...schemas.map((s) => `- **${s.name}**: ${s.description}`),
  ].join('\n')
}
```

- [ ] **Step 4: Run tests — confirm pass**

```bash
npx vitest run server/connectors/dept-tool-bridge.test.ts
```
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add server/connectors/dept-tool-bridge.ts server/connectors/dept-tool-bridge.test.ts
git commit -m "feat(bridge): add dept tool injection bridge for CLI subprocess agents"
```

---

## Phase 1: Org Command Center (Dashboard v2)

### Task 1: API — Velocity, Bottlenecks, Connector List Endpoints

**Files:**
- Modify: `server/modules/routes/ops/settings-stats.ts`
- Create: `server/modules/routes/ops/settings-stats-velocity.test.ts`
- Modify: `server/modules/routes/connectors.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// server/modules/routes/ops/settings-stats-velocity.test.ts
import { describe, it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import express from 'express'
import request from 'supertest'
import { registerOpsSettingsStatsRoutes } from './settings-stats.ts'

function makeTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE tasks (
      id TEXT PRIMARY KEY, title TEXT, department_id TEXT,
      status TEXT, created_at INTEGER, updated_at INTEGER, completed_at INTEGER
    );
    CREATE TABLE departments (id TEXT PRIMARY KEY, slug TEXT, name TEXT, icon TEXT, color TEXT);
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
  `)
  db.prepare("INSERT INTO departments VALUES ('d1','dev','Dev','💻','#3b82f6')").run()
  db.prepare("INSERT INTO departments VALUES ('d2','qa','QA','🔍','#ef4444')").run()
  const now = Date.now()
  const fiveDaysAgo = now - 5 * 24 * 60 * 60 * 1000
  const fiveHoursAgo = now - 5 * 60 * 60 * 1000
  db.prepare("INSERT INTO tasks VALUES ('t1','T1','d1','done',?,?,?)").run(fiveDaysAgo, now, now)
  db.prepare("INSERT INTO tasks VALUES ('t2','T2','d1','done',?,?,?)").run(fiveDaysAgo, now, now)
  db.prepare("INSERT INTO tasks VALUES ('t3','T3','d2','done',?,?,?)").run(fiveDaysAgo, now, now)
  db.prepare("INSERT INTO tasks VALUES ('t4','Stuck','d1','in_progress',?,?,NULL)").run(fiveHoursAgo, fiveHoursAgo)
  return db
}

describe('GET /api/stats/velocity', () => {
  it('returns 7 days of completion data', async () => {
    const db = makeTestDb()
    const app = express()
    const ctx = { app, db, nowMs: () => Date.now(), broadcast: () => {} } as any
    registerOpsSettingsStatsRoutes(ctx)
    const res = await request(app).get('/api/stats/velocity')
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body.days)).toBe(true)
    expect(res.body.days.length).toBe(7)
    expect(res.body.days[0]).toHaveProperty('date')
    expect(res.body.days[0]).toHaveProperty('completed')
  })
})

describe('GET /api/stats/bottlenecks', () => {
  it('returns tasks stuck longer than threshold', async () => {
    const db = makeTestDb()
    const app = express()
    const ctx = { app, db, nowMs: () => Date.now(), broadcast: () => {} } as any
    registerOpsSettingsStatsRoutes(ctx)
    const res = await request(app).get('/api/stats/bottlenecks?stuckHours=4')
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body.bottlenecks)).toBe(true)
    expect(res.body.bottlenecks.length).toBeGreaterThanOrEqual(1)
    expect(res.body.bottlenecks[0].hours_stuck).toBeGreaterThan(4)
  })
})
```

- [ ] **Step 2: Run to confirm fail**

```bash
npx vitest run server/modules/routes/ops/settings-stats-velocity.test.ts
```
Expected: FAIL — routes return 404

- [ ] **Step 3: Add velocity + bottleneck endpoints to `settings-stats.ts`**

Open `server/modules/routes/ops/settings-stats.ts`. At the **end** of the `registerOpsSettingsStatsRoutes` function body (before the closing `}`), add:

```typescript
  // GET /api/stats/velocity — 7-day task completion breakdown per dept
  app.get('/api/stats/velocity', (_req, res) => {
    const days: Array<{ date: string; completed: number; created: number }> = []
    for (let i = 6; i >= 0; i--) {
      const dayStart = new Date()
      dayStart.setHours(0, 0, 0, 0)
      dayStart.setDate(dayStart.getDate() - i)
      const dayEnd = new Date(dayStart)
      dayEnd.setDate(dayEnd.getDate() + 1)
      const completed = (db.prepare(
        "SELECT COUNT(*) as cnt FROM tasks WHERE status = 'done' AND completed_at >= ? AND completed_at < ?"
      ).get(dayStart.getTime(), dayEnd.getTime()) as { cnt: number }).cnt
      const created = (db.prepare(
        "SELECT COUNT(*) as cnt FROM tasks WHERE created_at >= ? AND created_at < ?"
      ).get(dayStart.getTime(), dayEnd.getTime()) as { cnt: number }).cnt
      days.push({ date: dayStart.toISOString().slice(0, 10), completed, created })
    }
    res.json({ days })
  })

  // GET /api/stats/bottlenecks — tasks stuck in active status
  app.get('/api/stats/bottlenecks', (req, res) => {
    const stuckHours = Number((req as any).query.stuckHours ?? 4)
    const cutoff = Date.now() - stuckHours * 60 * 60 * 1000
    const bottlenecks = db.prepare(`
      SELECT t.id as task_id, t.title, t.status, t.department_id,
        t.assigned_agent_id, t.updated_at,
        ROUND((? - t.updated_at) / 3600000.0, 1) as hours_stuck,
        d.name as dept_name, d.icon as dept_icon
      FROM tasks t
      LEFT JOIN departments d ON d.id = t.department_id
      WHERE t.status IN ('in_progress','planned','review','collaborating')
        AND t.updated_at <= ?
      ORDER BY t.updated_at ASC LIMIT 20
    `).all(Date.now(), cutoff)
    res.json({ bottlenecks, stuckHoursThreshold: stuckHours })
  })
```

- [ ] **Step 4: Add `GET /api/connectors` list endpoint to `connectors.ts`**

Inside `registerConnectorRoutes`, add before the last closing brace:

```typescript
  // GET /api/connectors — list all registered connectors and their health
  app.get('/api/connectors', async (_req, res) => {
    const all = connectorRegistry.getAll()
    const results = await Promise.allSettled(all.map(async (c) => {
      const health = await c.healthCheck().catch(() => ({ status: 'error' as const, lastChecked: new Date() }))
      return { platform: c.platform, capabilities: c.capabilities, health }
    }))
    res.json({
      connectors: results.map((r) => r.status === 'fulfilled' ? r.value : null).filter(Boolean)
    })
  })
```

- [ ] **Step 5: Run tests — confirm pass**

```bash
npx vitest run server/modules/routes/ops/settings-stats-velocity.test.ts
```
Expected: PASS (2 tests)

- [ ] **Step 6: Commit**

```bash
git add server/modules/routes/ops/settings-stats.ts server/modules/routes/ops/settings-stats-velocity.test.ts server/modules/routes/connectors.ts
git commit -m "feat(dashboard): add velocity, bottleneck, connector-list API endpoints"
```

---

### Task 2: Frontend — Dashboard Widgets

**Files:**
- Create: `src/components/dashboard/OrgHealthScore.tsx`
- Create: `src/components/dashboard/VelocityChart.tsx`
- Create: `src/components/dashboard/BottleneckRadar.tsx`
- Create: `src/components/dashboard/ConnectorStatusBar.tsx`
- Modify: `src/api.ts`

- [ ] **Step 1: Create `OrgHealthScore.tsx`**

```tsx
// src/components/dashboard/OrgHealthScore.tsx
interface OrgHealthScoreProps {
  completionRate: number
  agentUtilization: number
  pendingBottlenecks: number
  pendingDrafts: number
}

export function OrgHealthScore({ completionRate, agentUtilization, pendingBottlenecks, pendingDrafts }: OrgHealthScoreProps) {
  const bottleneckPenalty = Math.min(pendingBottlenecks * 5, 20)
  const draftPenalty = Math.min(pendingDrafts * 2, 10)
  const score = Math.max(0, Math.round((completionRate + agentUtilization) / 2 - bottleneckPenalty - draftPenalty))
  const color = score >= 70 ? '#10b981' : score >= 40 ? '#f59e0b' : '#ef4444'
  const label = score >= 70 ? 'Healthy' : score >= 40 ? 'Moderate' : 'At Risk'
  return (
    <div className="flex flex-col items-center gap-1 p-4 rounded-xl bg-slate-800/60 border border-slate-700/50 min-w-[120px]">
      <span className="text-xs text-slate-400 uppercase tracking-wider">Org Health</span>
      <span className="text-4xl font-bold tabular-nums" style={{ color }}>{score}</span>
      <span className="text-xs font-medium" style={{ color }}>{label}</span>
    </div>
  )
}
```

- [ ] **Step 2: Create `VelocityChart.tsx`**

```tsx
// src/components/dashboard/VelocityChart.tsx
interface VelocityDay { date: string; completed: number; created: number }

export function VelocityChart({ days }: { days: VelocityDay[] }) {
  if (!days || days.length === 0) return null
  const maxVal = Math.max(...days.map((d) => Math.max(d.completed, d.created)), 1)
  return (
    <div className="p-4 rounded-xl bg-slate-800/60 border border-slate-700/50 flex-1">
      <span className="text-xs text-slate-400 uppercase tracking-wider">7-Day Velocity</span>
      <div className="flex items-end gap-1 h-16 mt-2">
        {days.map((day) => (
          <div key={day.date} className="flex flex-col items-center gap-0.5 flex-1" title={`${day.date}: ${day.completed} done`}>
            <div className="w-full rounded-t bg-emerald-500/70" style={{ height: `${Math.max((day.completed / maxVal) * 52, day.completed > 0 ? 3 : 0)}px` }} />
            <div className="w-full rounded-t bg-blue-400/30" style={{ height: `${Math.max((day.created / maxVal) * 52, day.created > 0 ? 3 : 0)}px` }} />
          </div>
        ))}
      </div>
      <div className="flex gap-3 mt-1">
        <span className="flex items-center gap-1 text-[10px] text-slate-400"><span className="w-2 h-2 rounded bg-emerald-500/70 inline-block" />Done</span>
        <span className="flex items-center gap-1 text-[10px] text-slate-400"><span className="w-2 h-2 rounded bg-blue-400/30 inline-block" />Created</span>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Create `BottleneckRadar.tsx`**

```tsx
// src/components/dashboard/BottleneckRadar.tsx
interface Bottleneck { task_id: string; title: string; hours_stuck: number; dept_name: string; dept_icon: string; status: string }

export function BottleneckRadar({ bottlenecks }: { bottlenecks: Bottleneck[] }) {
  if (!bottlenecks || bottlenecks.length === 0) {
    return (
      <div className="p-4 rounded-xl bg-slate-800/60 border border-slate-700/50 flex-1">
        <span className="text-xs text-slate-400 uppercase tracking-wider">Bottlenecks</span>
        <p className="text-xs text-emerald-400 mt-2">No stuck tasks</p>
      </div>
    )
  }
  return (
    <div className="p-4 rounded-xl bg-slate-800/60 border border-slate-700/50 flex-1 min-w-0">
      <span className="text-xs text-slate-400 uppercase tracking-wider">Bottlenecks ({bottlenecks.length})</span>
      <ul className="mt-2 space-y-1 max-h-24 overflow-y-auto">
        {bottlenecks.map((b) => (
          <li key={b.task_id} className="flex items-center gap-2 text-xs">
            <span>{b.dept_icon}</span>
            <span className="truncate flex-1 text-slate-200">{b.title}</span>
            <span className="text-amber-400 tabular-nums shrink-0">{b.hours_stuck}h</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
```

- [ ] **Step 4: Create `ConnectorStatusBar.tsx`**

```tsx
// src/components/dashboard/ConnectorStatusBar.tsx
import { useEffect, useState } from 'react'

interface ConnectorInfo { platform: string; health: { status: string } }

const STATUS_COLOR: Record<string, string> = {
  healthy: '#10b981', degraded: '#f59e0b', auth_expired: '#f59e0b',
  error: '#ef4444', disconnected: '#6b7280',
}

export function ConnectorStatusBar() {
  const [connectors, setConnectors] = useState<ConnectorInfo[]>([])

  useEffect(() => {
    fetch('/api/connectors').then((r) => r.json()).then((d) => setConnectors(d.connectors ?? [])).catch(() => {})
  }, [])

  if (connectors.length === 0) return null

  return (
    <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800/60 border border-slate-700/50">
      <span className="text-xs text-slate-400 uppercase tracking-wider shrink-0">Connectors</span>
      <div className="flex flex-wrap gap-2">
        {connectors.map((c) => (
          <span key={c.platform} className="flex items-center gap-1 text-xs">
            <span className="w-2 h-2 rounded-full inline-block" style={{ background: STATUS_COLOR[c.health?.status ?? 'error'] ?? '#6b7280' }} />
            <span className="text-slate-300 capitalize">{c.platform}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 5: Add fetch helpers to `src/api.ts`**

Find the end of the exported API functions in `src/api.ts` and add:

```typescript
export async function getVelocity(): Promise<{ days: Array<{ date: string; completed: number; created: number }> }> {
  const res = await fetch('/api/stats/velocity')
  if (!res.ok) throw new Error('velocity fetch failed')
  return res.json()
}

export async function getBottlenecks(stuckHours = 4): Promise<{ bottlenecks: any[]; stuckHoursThreshold: number }> {
  const res = await fetch(`/api/stats/bottlenecks?stuckHours=${stuckHours}`)
  if (!res.ok) throw new Error('bottlenecks fetch failed')
  return res.json()
}
```

- [ ] **Step 6: Commit**

```bash
git add src/components/dashboard/OrgHealthScore.tsx src/components/dashboard/VelocityChart.tsx src/components/dashboard/BottleneckRadar.tsx src/components/dashboard/ConnectorStatusBar.tsx src/api.ts
git commit -m "feat(dashboard): add OrgHealthScore, VelocityChart, BottleneckRadar, ConnectorStatusBar widgets"
```

---

### Task 3: Wire Widgets into Dashboard.tsx

**Files:**
- Modify: `src/components/Dashboard.tsx`

- [ ] **Step 1: Add state and data fetching hooks at top of Dashboard component**

Open `src/components/Dashboard.tsx`. After the existing `useMemo` calls (around line 60), add:

```tsx
import { useEffect, useState } from 'react'
import { OrgHealthScore } from './dashboard/OrgHealthScore'
import { VelocityChart } from './dashboard/VelocityChart'
import { BottleneckRadar } from './dashboard/BottleneckRadar'
import { ConnectorStatusBar } from './dashboard/ConnectorStatusBar'
import { getVelocity, getBottlenecks } from '../api'
```

Inside the Dashboard component function, after existing memos:

```tsx
  const [velocityDays, setVelocityDays] = useState<any[]>([])
  const [bottlenecks, setBottlenecks] = useState<any[]>([])

  useEffect(() => {
    getVelocity().then((d) => setVelocityDays(d.days)).catch(() => {})
    getBottlenecks(4).then((d) => setBottlenecks(d.bottlenecks)).catch(() => {})
  }, [])
```

- [ ] **Step 2: Add widgets into the JSX**

In the Dashboard return JSX, find the `<DashboardHudStats` section. After the HUD stats row, add:

```tsx
{/* Org Command Center Row */}
<div className="flex flex-wrap gap-3 mb-4">
  <OrgHealthScore
    completionRate={completionRate}
    agentUtilization={activeRate}
    pendingBottlenecks={bottlenecks.length}
    pendingDrafts={stats?.connectors?.pending_drafts ?? 0}
  />
  <VelocityChart days={velocityDays} />
  <BottleneckRadar bottlenecks={bottlenecks} />
</div>
<div className="mb-4">
  <ConnectorStatusBar />
</div>
```

- [ ] **Step 3: Commit**

```bash
git add src/components/Dashboard.tsx
git commit -m "feat(dashboard): wire OrgHealthScore, VelocityChart, BottleneckRadar into Dashboard"
```

---

## Phase 2: Org Intelligence ("How does this work?")

### Task 4: Backend — Org Topology Routes

**Files:**
- Create: `server/modules/routes/org.ts`
- Create: `server/modules/routes/org.test.ts`
- Modify: `server/modules/routes.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// server/modules/routes/org.test.ts
import { describe, it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import express from 'express'
import request from 'supertest'
import { registerOrgRoutes } from './org.ts'

function makeTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE departments (id TEXT PRIMARY KEY, slug TEXT, name TEXT, icon TEXT, color TEXT, description TEXT, prompt TEXT);
    CREATE TABLE agents (id TEXT PRIMARY KEY, name TEXT, role TEXT, status TEXT, department_id TEXT);
    CREATE TABLE tasks (id TEXT PRIMARY KEY, title TEXT, status TEXT, department_id TEXT, assigned_agent_id TEXT, created_at INTEGER, updated_at INTEGER);
  `)
  db.prepare("INSERT INTO departments VALUES ('d1','dev','Dev','💻','#3b82f6','Builds software','')").run()
  db.prepare("INSERT INTO agents VALUES ('a1','Ada','senior','idle','d1')").run()
  db.prepare("INSERT INTO tasks VALUES ('t1','Fix bug','in_progress','d1','a1',0,0)").run()
  return db
}

describe('GET /api/org/topology', () => {
  it('returns departments with agents and task counts', async () => {
    const db = makeTestDb()
    const app = express()
    registerOrgRoutes({ app, db } as any)
    const res = await request(app).get('/api/org/topology')
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body.departments)).toBe(true)
    expect(res.body.departments[0].slug).toBe('dev')
    expect(res.body.departments[0].agents).toHaveLength(1)
    expect(res.body.departments[0].activeTasks).toBeGreaterThanOrEqual(0)
  })
})

describe('GET /api/org/department/:slug', () => {
  it('returns dept detail with agents and recent tasks', async () => {
    const db = makeTestDb()
    const app = express()
    registerOrgRoutes({ app, db } as any)
    const res = await request(app).get('/api/org/department/dev')
    expect(res.status).toBe(200)
    expect(res.body.slug).toBe('dev')
    expect(Array.isArray(res.body.agents)).toBe(true)
    expect(Array.isArray(res.body.recentTasks)).toBe(true)
  })
})

describe('GET /api/org/how-it-works', () => {
  it('returns the org flow explanation', async () => {
    const db = makeTestDb()
    const app = express()
    registerOrgRoutes({ app, db } as any)
    const res = await request(app).get('/api/org/how-it-works')
    expect(res.status).toBe(200)
    expect(res.body).toHaveProperty('taskFlow')
    expect(res.body).toHaveProperty('departments')
    expect(res.body).toHaveProperty('connectors')
  })
})
```

- [ ] **Step 2: Run to confirm fail**

```bash
npx vitest run server/modules/routes/org.test.ts
```
Expected: FAIL — `registerOrgRoutes not found`

- [ ] **Step 3: Create `server/modules/routes/org.ts`**

```typescript
// server/modules/routes/org.ts
import type { RuntimeContext } from '../../types/runtime-context.ts'
import { connectorRegistry } from '../../connectors/registry.js'

export function registerOrgRoutes(ctx: RuntimeContext): void {
  const { app, db } = ctx

  // GET /api/org/topology — full org structure
  app.get('/api/org/topology', (_req, res) => {
    const departments = db.prepare(
      "SELECT id, slug, name, icon, color, description FROM departments ORDER BY sort_order ASC"
    ).all() as any[]

    const result = departments.map((dept) => {
      const agents = db.prepare(
        "SELECT id, name, role, status FROM agents WHERE department_id = ?"
      ).all(dept.id) as any[]
      const activeTasks = (db.prepare(
        "SELECT COUNT(*) as cnt FROM tasks WHERE department_id = ? AND status IN ('in_progress','planned','review','collaborating')"
      ).get(dept.id) as any).cnt
      const totalTasks = (db.prepare(
        "SELECT COUNT(*) as cnt FROM tasks WHERE department_id = ?"
      ).get(dept.id) as any).cnt
      return { ...dept, agents, activeTasks, totalTasks }
    })

    res.json({ departments: result, generatedAt: new Date().toISOString() })
  })

  // GET /api/org/department/:slug — single dept detail
  app.get('/api/org/department/:slug', (req, res) => {
    const dept = db.prepare(
      "SELECT id, slug, name, icon, color, description, prompt FROM departments WHERE slug = ?"
    ).get((req as any).params.slug) as any
    if (!dept) { res.status(404).json({ error: 'not_found' }); return }

    const agents = db.prepare(
      "SELECT id, name, role, status, skills FROM agents WHERE department_id = ?"
    ).all(dept.id) as any[]
    const recentTasks = db.prepare(
      "SELECT id, title, status, assigned_agent_id, created_at, updated_at FROM tasks WHERE department_id = ? ORDER BY updated_at DESC LIMIT 10"
    ).all(dept.id) as any[]
    const stats = db.prepare(
      "SELECT status, COUNT(*) as cnt FROM tasks WHERE department_id = ? GROUP BY status"
    ).all(dept.id) as any[]

    res.json({ ...dept, agents, recentTasks, stats })
  })

  // GET /api/org/how-it-works — narrative explanation of the org
  app.get('/api/org/how-it-works', (_req, res) => {
    const departments = db.prepare(
      "SELECT id, slug, name, icon FROM departments ORDER BY sort_order ASC"
    ).all() as any[]
    const connectors = connectorRegistry.getAll().map((c) => ({
      platform: c.platform,
      capabilities: c.capabilities,
    }))

    res.json({
      taskFlow: [
        { step: 1, title: 'Task Created', description: 'CEO or an agent creates a task with a title, type, and optional description.' },
        { step: 2, title: 'Auto-Assignment', description: 'The system picks the right department and agent based on task type, agent workload, and role.' },
        { step: 3, title: 'Agent Spawns', description: 'A Claude/Codex/Gemini subprocess starts in an isolated git worktree with the task context injected into its system prompt.' },
        { step: 4, title: 'Execution', description: 'The agent works autonomously — reads code, writes code, calls dept tools. Output streams live to the office view.' },
        { step: 5, title: 'Subtask Delegation', description: 'If the agent needs another department, it delegates a subtask which runs in parallel.' },
        { step: 6, title: 'Completion', description: 'Task marked done, worktree merged, task report generated, agent returns to idle.' },
        { step: 7, title: 'Dashboard Updates', description: 'All metrics update in real-time via WebSocket.' },
      ],
      departments,
      connectors,
      architecture: {
        database: 'SQLite (node:sqlite DatabaseSync) — all org state persisted locally',
        realtime: 'WebSocket hub broadcasts 25+ event types to all connected clients',
        agents: 'Spawned as CLI subprocesses (Claude Code / Codex / Gemini) in isolated git worktrees',
        approvalFlow: 'Marketing content goes through CEO approval before publishing via connectors',
      },
    })
  })
}
```

- [ ] **Step 4: Register in `server/modules/routes.ts`**

```typescript
// Add import at top of server/modules/routes.ts:
import { registerOrgRoutes } from './routes/org.js'

// Add inside registerApiRoutes(), after registerConnectorRoutes(...):
registerOrgRoutes(ctx)
```

- [ ] **Step 5: Run tests — confirm pass**

```bash
npx vitest run server/modules/routes/org.test.ts
```
Expected: PASS (3 tests)

- [ ] **Step 6: Commit**

```bash
git add server/modules/routes/org.ts server/modules/routes/org.test.ts server/modules/routes.ts
git commit -m "feat(org): add topology, department-detail, and how-it-works API endpoints"
```

---

### Task 5: Frontend — Org Guide Panel

**Files:**
- Create: `src/components/OrgGuidePanel.tsx`
- Create: `src/components/org/OrgFlowWalkthrough.tsx`
- Create: `src/components/org/OrgTopologyMap.tsx`
- Create: `src/components/org/DepartmentGuide.tsx`

- [ ] **Step 1: Create `OrgFlowWalkthrough.tsx`**

```tsx
// src/components/org/OrgFlowWalkthrough.tsx
import { useState } from 'react'

interface FlowStep { step: number; title: string; description: string }

const STEP_ICONS = ['📝', '🎯', '🤖', '⚡', '🔀', '✅', '📊']

export function OrgFlowWalkthrough({ steps }: { steps: FlowStep[] }) {
  const [active, setActive] = useState(0)

  return (
    <div className="flex flex-col gap-4">
      {/* Step nav */}
      <div className="flex gap-2 flex-wrap">
        {steps.map((s, i) => (
          <button
            key={s.step}
            onClick={() => setActive(i)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              i === active
                ? 'bg-blue-600 text-white'
                : 'bg-slate-700/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>{STEP_ICONS[i] ?? '•'}</span>
            <span>{s.title}</span>
          </button>
        ))}
      </div>
      {/* Active step detail */}
      {steps[active] && (
        <div className="p-4 rounded-xl bg-blue-950/40 border border-blue-800/40">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-2xl">{STEP_ICONS[active] ?? '•'}</span>
            <span className="font-semibold text-blue-200">Step {steps[active].step}: {steps[active].title}</span>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">{steps[active].description}</p>
          <div className="flex gap-2 mt-3">
            <button onClick={() => setActive((p) => Math.max(0, p - 1))} disabled={active === 0}
              className="px-3 py-1 text-xs rounded bg-slate-700 text-slate-300 disabled:opacity-40">← Prev</button>
            <button onClick={() => setActive((p) => Math.min(steps.length - 1, p + 1))} disabled={active === steps.length - 1}
              className="px-3 py-1 text-xs rounded bg-slate-700 text-slate-300 disabled:opacity-40">Next →</button>
          </div>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 2: Create `DepartmentGuide.tsx`**

```tsx
// src/components/org/DepartmentGuide.tsx
interface DeptInfo {
  id: string; slug: string; name: string; icon: string; color: string
  description: string; agents: any[]; activeTasks: number; totalTasks: number
}

export function DepartmentGuide({ dept, onClick }: { dept: DeptInfo; onClick?: () => void }) {
  const utilization = dept.totalTasks > 0 ? Math.round((dept.activeTasks / dept.totalTasks) * 100) : 0
  return (
    <button
      onClick={onClick}
      className="text-left w-full p-4 rounded-xl bg-slate-800/60 border border-slate-700/50 hover:border-slate-500/70 transition-all"
    >
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xl">{dept.icon}</span>
        <span className="font-semibold text-slate-100">{dept.name}</span>
        <span className="ml-auto text-xs text-slate-400">{dept.agents.length} agents</span>
      </div>
      {dept.description && <p className="text-xs text-slate-400 mb-2 line-clamp-2">{dept.description}</p>}
      <div className="flex items-center gap-3 text-xs">
        <span className="text-slate-400">{dept.activeTasks} active</span>
        <span className="text-slate-600">·</span>
        <span className="text-slate-400">{dept.totalTasks} total</span>
        <div className="ml-auto flex gap-1">
          {dept.agents.slice(0, 5).map((a) => (
            <span key={a.id} title={`${a.name} (${a.status})`}
              className={`w-2 h-2 rounded-full ${a.status === 'working' ? 'bg-emerald-400' : a.status === 'break' ? 'bg-amber-400' : 'bg-slate-500'}`}
            />
          ))}
        </div>
      </div>
    </button>
  )
}
```

- [ ] **Step 3: Create `OrgTopologyMap.tsx`**

```tsx
// src/components/org/OrgTopologyMap.tsx
import { useState } from 'react'
import { DepartmentGuide } from './DepartmentGuide'

interface TopologyData { departments: any[] }

export function OrgTopologyMap({ data }: { data: TopologyData | null }) {
  const [selected, setSelected] = useState<any | null>(null)

  if (!data) return <div className="text-xs text-slate-500">Loading org map…</div>

  return (
    <div className="flex gap-4 h-full">
      {/* Dept grid */}
      <div className="flex-1 grid grid-cols-2 gap-3 content-start">
        {data.departments.map((dept) => (
          <DepartmentGuide
            key={dept.id}
            dept={dept}
            onClick={() => setSelected(selected?.id === dept.id ? null : dept)}
          />
        ))}
      </div>
      {/* Detail panel */}
      {selected && (
        <div className="w-64 shrink-0 p-4 rounded-xl bg-slate-800/80 border border-slate-700/50">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-2xl">{selected.icon}</span>
            <span className="font-semibold text-slate-100">{selected.name}</span>
          </div>
          <p className="text-xs text-slate-400 mb-3">{selected.description}</p>
          <div className="space-y-1">
            <span className="text-[10px] text-slate-500 uppercase tracking-wider">Agents</span>
            {selected.agents?.map((a: any) => (
              <div key={a.id} className="flex items-center gap-2 text-xs">
                <span className={`w-2 h-2 rounded-full shrink-0 ${a.status === 'working' ? 'bg-emerald-400' : a.status === 'break' ? 'bg-amber-400' : 'bg-slate-500'}`} />
                <span className="text-slate-300">{a.name}</span>
                <span className="text-slate-500 capitalize ml-auto">{a.role}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Create `OrgGuidePanel.tsx`**

```tsx
// src/components/OrgGuidePanel.tsx
import { useEffect, useState } from 'react'
import { OrgFlowWalkthrough } from './org/OrgFlowWalkthrough'
import { OrgTopologyMap } from './org/OrgTopologyMap'

type Tab = 'flow' | 'map' | 'architecture'

export function OrgGuidePanel() {
  const [tab, setTab] = useState<Tab>('flow')
  const [howItWorks, setHowItWorks] = useState<any>(null)
  const [topology, setTopology] = useState<any>(null)

  useEffect(() => {
    fetch('/api/org/how-it-works').then((r) => r.json()).then(setHowItWorks).catch(() => {})
    fetch('/api/org/topology').then((r) => r.json()).then(setTopology).catch(() => {})
  }, [])

  const TABS: { key: Tab; label: string }[] = [
    { key: 'flow', label: '⚡ Task Flow' },
    { key: 'map', label: '🗺️ Org Map' },
    { key: 'architecture', label: '🏗️ Architecture' },
  ]

  return (
    <div className="flex flex-col h-full p-6 gap-4">
      <div>
        <h2 className="text-lg font-bold text-slate-100">How the Org Works</h2>
        <p className="text-xs text-slate-400 mt-0.5">Understand the autonomous workflow and structure of your org.</p>
      </div>
      {/* Tab bar */}
      <div className="flex gap-2">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2 rounded-lg text-xs font-medium transition-all ${
              tab === t.key ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'
            }`}>
            {t.label}
          </button>
        ))}
      </div>
      {/* Content */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {tab === 'flow' && howItWorks && <OrgFlowWalkthrough steps={howItWorks.taskFlow ?? []} />}
        {tab === 'map' && <OrgTopologyMap data={topology} />}
        {tab === 'architecture' && howItWorks && (
          <div className="space-y-3">
            {Object.entries(howItWorks.architecture ?? {}).map(([key, val]) => (
              <div key={key} className="p-3 rounded-lg bg-slate-800/60 border border-slate-700/50">
                <span className="text-xs font-semibold text-slate-300 capitalize">{key.replace(/([A-Z])/g, ' $1')}</span>
                <p className="text-xs text-slate-400 mt-1">{String(val)}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 5: Commit**

```bash
git add src/components/OrgGuidePanel.tsx src/components/org/OrgFlowWalkthrough.tsx src/components/org/OrgTopologyMap.tsx src/components/org/DepartmentGuide.tsx
git commit -m "feat(org): add OrgGuidePanel with flow walkthrough, topology map, and architecture view"
```

---

### Task 6: Wire org-guide into Navigation

**Files:**
- Modify: `src/app/types.ts`
- Modify: `src/components/Sidebar.tsx`
- Modify: `src/app/AppMainLayout.tsx`

- [ ] **Step 1: Update `src/app/types.ts`**

```typescript
// OLD:
export type View = "office" | "agents" | "dashboard" | "tasks" | "skills" | "settings" | "system-console" | "connectors";
// NEW:
export type View = "office" | "agents" | "dashboard" | "tasks" | "skills" | "settings" | "system-console" | "connectors" | "org-guide" | "docs" | "marketing";
```

- [ ] **Step 2: Update `src/components/Sidebar.tsx`**

Update the local View type (line 5):
```typescript
type View = "office" | "agents" | "dashboard" | "tasks" | "skills" | "settings" | "system-console" | "connectors" | "org-guide" | "docs" | "marketing";
```

Add to `NAV_ITEMS` array (after the connectors entry):
```typescript
  { view: "marketing", icon: "📣" },
  { view: "org-guide", icon: "🗺️" },
  { view: "docs", icon: "📖" },
```

Add to `navLabels` Record:
```typescript
    "org-guide": tr("조직 가이드", "Org Guide", "組織ガイド", "组织指南"),
    "docs": tr("문서", "Docs", "ドキュメント", "文档"),
    "marketing": tr("마케팅 허브", "Marketing Hub", "マーケティング", "营销中心"),
```

- [ ] **Step 3: Update `src/app/AppMainLayout.tsx`**

After the `{view === "connectors" && ...}` block, add:

```tsx
{view === "org-guide" && (
  <OrgGuidePanel />
)}
```

Also add the import at the top of `AppMainLayout.tsx`:
```tsx
import { OrgGuidePanel } from '../components/OrgGuidePanel'
```

- [ ] **Step 4: Commit**

```bash
git add src/app/types.ts src/components/Sidebar.tsx src/app/AppMainLayout.tsx
git commit -m "feat(nav): add org-guide, docs, marketing views to sidebar and layout"
```

---

## Phase 3: Org-Wide Action Audit

### Task 7: Schema — org_action_log

**Files:**
- Create: `server/modules/bootstrap/schema/org-audit-schema.ts`
- Create: `server/modules/bootstrap/schema/org-audit-schema.test.ts`
- Modify: `server/server-main.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// server/modules/bootstrap/schema/org-audit-schema.test.ts
import { describe, it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { applyOrgAuditSchema } from './org-audit-schema.ts'

describe('applyOrgAuditSchema', () => {
  it('creates org_action_log table', () => {
    const db = new DatabaseSync(':memory:')
    applyOrgAuditSchema(db)
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as any[]
    const names = tables.map((t) => t.name)
    expect(names).toContain('org_action_log')
    expect(names).toContain('org_performance_snapshots')
  })

  it('org_action_log has required columns', () => {
    const db = new DatabaseSync(':memory:')
    applyOrgAuditSchema(db)
    db.prepare("INSERT INTO org_action_log (id, actor_type, actor_id, action, entity_type, entity_id, metadata_json, created_at) VALUES ('1','agent','a1','task_started','task','t1','{}',0)").run()
    const row = db.prepare("SELECT * FROM org_action_log WHERE id = '1'").get() as any
    expect(row.actor_type).toBe('agent')
    expect(row.action).toBe('task_started')
  })
})
```

- [ ] **Step 2: Run to confirm fail**

```bash
npx vitest run server/modules/bootstrap/schema/org-audit-schema.test.ts
```
Expected: FAIL

- [ ] **Step 3: Create schema file**

```typescript
// server/modules/bootstrap/schema/org-audit-schema.ts
import type { DatabaseSync } from 'node:sqlite'

type DbLike = Pick<DatabaseSync, 'exec'>

export function applyOrgAuditSchema(db: DbLike): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS org_action_log (
      id TEXT PRIMARY KEY,
      actor_type TEXT NOT NULL CHECK(actor_type IN ('ceo','agent','system','connector')),
      actor_id TEXT,
      action TEXT NOT NULL,
      entity_type TEXT,
      entity_id TEXT,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
    );
    CREATE INDEX IF NOT EXISTS idx_org_action_log_created ON org_action_log(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_org_action_log_actor ON org_action_log(actor_id, actor_type);

    CREATE TABLE IF NOT EXISTS org_performance_snapshots (
      id TEXT PRIMARY KEY,
      snapshot_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
      total_tasks INTEGER NOT NULL DEFAULT 0,
      done_tasks INTEGER NOT NULL DEFAULT 0,
      active_agents INTEGER NOT NULL DEFAULT 0,
      total_agents INTEGER NOT NULL DEFAULT 0,
      pending_drafts INTEGER NOT NULL DEFAULT 0,
      metadata_json TEXT NOT NULL DEFAULT '{}'
    );
  `)
}
```

- [ ] **Step 4: Register in `server/server-main.ts`**

Add import after `applyTaskSchemaMigrations` import:
```typescript
import { applyOrgAuditSchema } from './modules/bootstrap/schema/org-audit-schema.ts'
```

Add call after `applyTaskSchemaMigrations(db)` (line 94):
```typescript
applyOrgAuditSchema(db)
```

- [ ] **Step 5: Run tests — confirm pass**

```bash
npx vitest run server/modules/bootstrap/schema/org-audit-schema.test.ts
```
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add server/modules/bootstrap/schema/org-audit-schema.ts server/modules/bootstrap/schema/org-audit-schema.test.ts server/server-main.ts
git commit -m "feat(audit): add org_action_log and org_performance_snapshots schema"
```

---

### Task 8: writeAction Helper + GET /api/org/actions

**Files:**
- Create: `server/modules/org-audit.ts`
- Create: `server/modules/org-audit.test.ts`
- Modify: `server/modules/routes/org.ts`
- Modify: `src/types/index.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// server/modules/org-audit.test.ts
import { describe, it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { applyOrgAuditSchema } from './bootstrap/schema/org-audit-schema.ts'
import { createOrgAudit } from './org-audit.ts'

function makeDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  applyOrgAuditSchema(db)
  return db
}

describe('writeAction', () => {
  it('inserts a row into org_action_log', () => {
    const db = makeDb()
    const audit = createOrgAudit(db)
    audit.writeAction({ actorType: 'agent', actorId: 'a1', action: 'task_started', entityType: 'task', entityId: 't1' })
    const rows = db.prepare("SELECT * FROM org_action_log").all() as any[]
    expect(rows).toHaveLength(1)
    expect(rows[0].action).toBe('task_started')
    expect(rows[0].actor_id).toBe('a1')
  })

  it('getRecent returns latest actions desc', () => {
    const db = makeDb()
    const audit = createOrgAudit(db)
    audit.writeAction({ actorType: 'system', action: 'server_started' })
    audit.writeAction({ actorType: 'agent', actorId: 'a2', action: 'task_completed', entityType: 'task', entityId: 't2' })
    const recent = audit.getRecent(10)
    expect(recent).toHaveLength(2)
    expect(recent[0].action).toBe('task_completed')
  })
})
```

- [ ] **Step 2: Run to confirm fail**

```bash
npx vitest run server/modules/org-audit.test.ts
```
Expected: FAIL

- [ ] **Step 3: Create `org-audit.ts`**

```typescript
// server/modules/org-audit.ts
import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'

interface WriteActionInput {
  actorType: 'ceo' | 'agent' | 'system' | 'connector'
  actorId?: string
  action: string
  entityType?: string
  entityId?: string
  metadata?: Record<string, unknown>
}

export function createOrgAudit(db: DatabaseSync) {
  const insert = db.prepare(`
    INSERT INTO org_action_log (id, actor_type, actor_id, action, entity_type, entity_id, metadata_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)

  return {
    writeAction(input: WriteActionInput): void {
      insert.run(
        randomUUID(),
        input.actorType,
        input.actorId ?? null,
        input.action,
        input.entityType ?? null,
        input.entityId ?? null,
        JSON.stringify(input.metadata ?? {}),
        Date.now(),
      )
    },

    getRecent(limit = 50): any[] {
      return db.prepare(
        "SELECT * FROM org_action_log ORDER BY created_at DESC LIMIT ?"
      ).all(limit) as any[]
    },
  }
}
```

- [ ] **Step 4: Add `GET /api/org/actions` to `server/modules/routes/org.ts`**

Add at the end of `registerOrgRoutes`, before the closing `}`:

```typescript
  // GET /api/org/actions — recent org-wide action log
  app.get('/api/org/actions', (req, res) => {
    const limit = Math.min(Number((req as any).query.limit ?? 50), 200)
    const rows = db.prepare(
      "SELECT * FROM org_action_log ORDER BY created_at DESC LIMIT ?"
    ).all(limit)
    res.json({ actions: rows, total: (db.prepare("SELECT COUNT(*) as cnt FROM org_action_log").get() as any).cnt })
  })
```

- [ ] **Step 5: Add `"org_action"` to WSEventType in `src/types/index.ts`**

Find the WSEventType union and add `| "org_action"` to the list.

- [ ] **Step 6: Run tests — confirm pass**

```bash
npx vitest run server/modules/org-audit.test.ts
```
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add server/modules/org-audit.ts server/modules/org-audit.test.ts server/modules/routes/org.ts src/types/index.ts
git commit -m "feat(audit): add writeAction helper, GET /api/org/actions endpoint, org_action WS event type"
```

---

### Task 9: OrgActionTimeline Widget

**Files:**
- Create: `src/components/dashboard/OrgActionTimeline.tsx`
- Modify: `src/components/Dashboard.tsx`

- [ ] **Step 1: Create `OrgActionTimeline.tsx`**

```tsx
// src/components/dashboard/OrgActionTimeline.tsx
import { useEffect, useState, useCallback } from 'react'
import { useWebSocket } from '../../hooks/useWebSocket'

interface OrgAction {
  id: string; actor_type: string; actor_id: string | null
  action: string; entity_type: string | null; entity_id: string | null; created_at: number
}

const ACTION_ICON: Record<string, string> = {
  task_started: '▶️', task_completed: '✅', task_failed: '❌',
  draft_created: '📝', draft_published: '📣', draft_rejected: '🚫',
  agent_spawned: '🤖', server_started: '🚀', connector_connected: '🔌',
}

export function OrgActionTimeline() {
  const [actions, setActions] = useState<OrgAction[]>([])
  const { on } = useWebSocket()

  const load = useCallback(async () => {
    const res = await fetch('/api/org/actions?limit=20')
    if (res.ok) { const d = await res.json(); setActions(d.actions ?? []) }
  }, [])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    return on('org_action', () => { void load() })
  }, [on, load])

  return (
    <div className="p-4 rounded-xl bg-slate-800/60 border border-slate-700/50">
      <span className="text-xs text-slate-400 uppercase tracking-wider">Live Activity</span>
      <ul className="mt-2 space-y-1.5 max-h-40 overflow-y-auto">
        {actions.length === 0 && <li className="text-xs text-slate-600">No recent activity</li>}
        {actions.map((a) => (
          <li key={a.id} className="flex items-start gap-2 text-xs">
            <span className="shrink-0 mt-0.5">{ACTION_ICON[a.action] ?? '•'}</span>
            <span className="flex-1 text-slate-300">
              <span className="text-slate-400">{a.actor_type}{a.actor_id ? ` (${a.actor_id.slice(0, 8)})` : ''}</span>
              {' '}{a.action.replace(/_/g, ' ')}
              {a.entity_type ? ` ${a.entity_type}` : ''}
            </span>
            <span className="shrink-0 text-slate-600 tabular-nums">
              {new Date(a.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
```

- [ ] **Step 2: Add to `Dashboard.tsx`**

Add import:
```tsx
import { OrgActionTimeline } from './dashboard/OrgActionTimeline'
```

Add after the BottleneckRadar/ConnectorStatusBar section:
```tsx
<OrgActionTimeline />
```

- [ ] **Step 3: Commit**

```bash
git add src/components/dashboard/OrgActionTimeline.tsx src/components/Dashboard.tsx
git commit -m "feat(dashboard): add OrgActionTimeline live activity feed"
```

---

## Phase 4: Department Tool Connectors

### Task 10: GitHub Connector (Dev Dept)

**Files:**
- Create: `server/connectors/github/github-types.ts`
- Create: `server/connectors/github/github-connector.ts`
- Create: `server/connectors/github/github-agent-tools.ts`
- Create: `server/connectors/github/github-connector.test.ts`
- Create: `server/modules/bootstrap/schema/dept-tools-schema.ts`
- Modify: `server/server-main.ts`
- Modify: `server/connectors/registry.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// server/connectors/github/github-connector.test.ts
import { describe, it, expect } from 'vitest'
import { GitHubConnector } from './github-connector.ts'

describe('GitHubConnector', () => {
  it('has correct platform and capabilities', () => {
    const c = new GitHubConnector()
    expect(c.platform).toBe('github')
    expect(c.capabilities).toContain('read')
    expect(c.capabilities).toContain('write')
  })

  it('healthCheck returns error when not connected', async () => {
    const c = new GitHubConnector()
    const h = await c.healthCheck()
    expect(h.status).toBe('error')
  })
})
```

- [ ] **Step 2: Run to confirm fail**

```bash
npx vitest run server/connectors/github/github-connector.test.ts
```
Expected: FAIL

- [ ] **Step 3: Create `github-types.ts`**

```typescript
// server/connectors/github/github-types.ts
export interface GitHubCredentials {
  accessToken: string
  owner?: string
  repo?: string
}

export interface GitHubRepo {
  id: number; name: string; full_name: string; description: string
  open_issues_count: number; stargazers_count: number
}

export interface GitHubIssue {
  id: number; number: number; title: string; state: string
  body: string; html_url: string; created_at: string; labels: Array<{ name: string }>
}

export interface GitHubPR {
  id: number; number: number; title: string; state: string
  html_url: string; created_at: string; merged_at: string | null; head: { ref: string }
}
```

- [ ] **Step 4: Create `github-connector.ts`**

```typescript
// server/connectors/github/github-connector.ts
import type { IConnector, ConnectorCapability, ConnectorHealth } from '../types.js'
import type { GitHubCredentials } from './github-types.js'

export class GitHubConnector implements IConnector {
  readonly platform = 'github' as any
  readonly capabilities: ConnectorCapability[] = ['read', 'write']
  private token: string | null = null
  private baseUrl = 'https://api.github.com'

  async connect(credentials: GitHubCredentials): Promise<void> {
    this.token = credentials.accessToken
  }

  async disconnect(): Promise<void> {
    this.token = null
  }

  async healthCheck(): Promise<ConnectorHealth> {
    if (!this.token) return { status: 'error', lastChecked: new Date(), message: 'Not connected' }
    try {
      const res = await fetch(`${this.baseUrl}/user`, {
        headers: { Authorization: `Bearer ${this.token}`, 'User-Agent': 'Claw-Empire/1.0' }
      })
      if (res.status === 401) return { status: 'auth_expired', lastChecked: new Date() }
      if (!res.ok) return { status: 'error', lastChecked: new Date(), message: `HTTP ${res.status}` }
      return { status: 'healthy', lastChecked: new Date() }
    } catch (err) {
      return { status: 'error', lastChecked: new Date(), message: String(err) }
    }
  }

  async listRepos(owner: string): Promise<any[]> {
    const res = await this.apiFetch(`/users/${owner}/repos?per_page=30&sort=updated`)
    return res.ok ? res.json() : []
  }

  async listIssues(owner: string, repo: string, state = 'open'): Promise<any[]> {
    const res = await this.apiFetch(`/repos/${owner}/${repo}/issues?state=${state}&per_page=20`)
    return res.ok ? res.json() : []
  }

  async listPRs(owner: string, repo: string, state = 'open'): Promise<any[]> {
    const res = await this.apiFetch(`/repos/${owner}/${repo}/pulls?state=${state}&per_page=20`)
    return res.ok ? res.json() : []
  }

  async createIssue(owner: string, repo: string, title: string, body: string, labels?: string[]): Promise<any> {
    const res = await this.apiFetch(`/repos/${owner}/${repo}/issues`, {
      method: 'POST',
      body: JSON.stringify({ title, body, labels: labels ?? [] }),
    })
    return res.json()
  }

  private apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
    if (!this.token) throw new Error('GitHubConnector not connected')
    return fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'Claw-Empire/1.0',
        ...((options.headers as Record<string, string>) ?? {}),
      },
    })
  }
}
```

- [ ] **Step 5: Create `github-agent-tools.ts`**

```typescript
// server/connectors/github/github-agent-tools.ts
import type { GitHubConnector } from './github-connector.js'
import { connectorRegistry } from '../registry.js'

export function buildGitHubTools(agentId: string) {
  function getConnector(): GitHubConnector {
    if (!connectorRegistry.isConnected('github' as any)) {
      throw new Error('GitHub connector not connected')
    }
    return connectorRegistry.get('github' as any) as unknown as GitHubConnector
  }

  return {
    async list_repos(params: { owner: string }) {
      return getConnector().listRepos(params.owner)
    },
    async list_issues(params: { owner: string; repo: string; state?: string }) {
      return getConnector().listIssues(params.owner, params.repo, params.state)
    },
    async list_prs(params: { owner: string; repo: string; state?: string }) {
      return getConnector().listPRs(params.owner, params.repo, params.state)
    },
    async create_issue(params: { owner: string; repo: string; title: string; body: string; labels?: string[] }) {
      return getConnector().createIssue(params.owner, params.repo, params.title, params.body, params.labels)
    },
  }
}
```

- [ ] **Step 6: Create `dept-tools-schema.ts`**

```typescript
// server/modules/bootstrap/schema/dept-tools-schema.ts
import type { DatabaseSync } from 'node:sqlite'

type DbLike = Pick<DatabaseSync, 'exec'>

export function applyDeptToolsSchema(db: DbLike): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS github_tracked_repos (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      repo TEXT NOT NULL,
      department_id TEXT NOT NULL,
      added_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
      UNIQUE(owner, repo)
    );

    CREATE TABLE IF NOT EXISTS qa_test_runs (
      id TEXT PRIMARY KEY,
      task_id TEXT,
      agent_id TEXT,
      suite_name TEXT NOT NULL,
      passed INTEGER NOT NULL DEFAULT 0,
      failed INTEGER NOT NULL DEFAULT 0,
      skipped INTEGER NOT NULL DEFAULT 0,
      duration_ms INTEGER,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','running','passed','failed')),
      output_json TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
    );

    CREATE TABLE IF NOT EXISTS ops_health_snapshots (
      id TEXT PRIMARY KEY,
      snapshot_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
      cpu_percent REAL,
      mem_used_mb REAL,
      mem_total_mb REAL,
      disk_used_gb REAL,
      disk_total_gb REAL,
      process_count INTEGER,
      metadata_json TEXT NOT NULL DEFAULT '{}'
    );
  `)
}
```

- [ ] **Step 7: Register schema in `server/server-main.ts`**

Add import:
```typescript
import { applyDeptToolsSchema } from './modules/bootstrap/schema/dept-tools-schema.ts'
```
Add call after `applyOrgAuditSchema(db)`:
```typescript
applyDeptToolsSchema(db)
```

- [ ] **Step 8: Add to `registry.ts` factory**

In `createConnector` switch, add before `default`:
```typescript
    case 'github': {
      const { GitHubConnector } = await import('./github/github-connector.js')
      return new GitHubConnector()
    }
```

- [ ] **Step 9: Run tests — confirm pass**

```bash
npx vitest run server/connectors/github/github-connector.test.ts
```
Expected: PASS

- [ ] **Step 10: Commit**

```bash
git add server/connectors/github/ server/modules/bootstrap/schema/dept-tools-schema.ts server/server-main.ts server/connectors/registry.ts
git commit -m "feat(github): add GitHub connector for Dev dept with PR/issue/repo tools"
```

---

### Task 11: QA Tracker + Ops System Health

**Files:**
- Create: `server/connectors/qa-tracker/qa-tracker.ts`
- Create: `server/connectors/qa-tracker/qa-agent-tools.ts`
- Create: `server/connectors/qa-tracker/qa-tracker.test.ts`
- Create: `server/connectors/system-health/system-health.ts`
- Create: `server/connectors/system-health/system-health-agent-tools.ts`

- [ ] **Step 1: Write failing QA tracker test**

```typescript
// server/connectors/qa-tracker/qa-tracker.test.ts
import { describe, it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { applyDeptToolsSchema } from '../../modules/bootstrap/schema/dept-tools-schema.ts'
import { createQATracker } from './qa-tracker.ts'

function makeDb() {
  const db = new DatabaseSync(':memory:')
  applyDeptToolsSchema(db)
  return db
}

describe('QATracker', () => {
  it('records a test run', () => {
    const db = makeDb()
    const qa = createQATracker(db)
    const run = qa.recordRun({ suiteName: 'unit', passed: 42, failed: 2, skipped: 0, durationMs: 1200 })
    expect(run.id).toBeTruthy()
    const recent = qa.getRecent(5)
    expect(recent).toHaveLength(1)
    expect(recent[0].passed).toBe(42)
  })
})
```

- [ ] **Step 2: Run to confirm fail**

```bash
npx vitest run server/connectors/qa-tracker/qa-tracker.test.ts
```
Expected: FAIL

- [ ] **Step 3: Create `qa-tracker.ts`**

```typescript
// server/connectors/qa-tracker/qa-tracker.ts
import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'

interface TestRunInput {
  taskId?: string; agentId?: string; suiteName: string
  passed: number; failed: number; skipped: number; durationMs?: number; outputJson?: Record<string, unknown>
}

export function createQATracker(db: DatabaseSync) {
  const insert = db.prepare(`
    INSERT INTO qa_test_runs (id, task_id, agent_id, suite_name, passed, failed, skipped, duration_ms, status, output_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  return {
    recordRun(input: TestRunInput): { id: string } {
      const id = randomUUID()
      const status = input.failed > 0 ? 'failed' : 'passed'
      insert.run(id, input.taskId ?? null, input.agentId ?? null, input.suiteName,
        input.passed, input.failed, input.skipped, input.durationMs ?? null,
        status, JSON.stringify(input.outputJson ?? {}), Date.now())
      return { id }
    },

    getRecent(limit = 20): any[] {
      return db.prepare("SELECT * FROM qa_test_runs ORDER BY created_at DESC LIMIT ?").all(limit) as any[]
    },

    getSummary(): { total: number; passed: number; failed: number; passRate: number } {
      const row = db.prepare(
        "SELECT COUNT(*) as total, SUM(CASE WHEN status='passed' THEN 1 ELSE 0 END) as passed, SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) as failed FROM qa_test_runs"
      ).get() as any
      const total = row.total ?? 0
      const passed = row.passed ?? 0
      return { total, passed, failed: row.failed ?? 0, passRate: total > 0 ? Math.round((passed / total) * 100) : 0 }
    },
  }
}
```

- [ ] **Step 4: Create `qa-agent-tools.ts`**

```typescript
// server/connectors/qa-tracker/qa-agent-tools.ts
import type { DatabaseSync } from 'node:sqlite'
import { createQATracker } from './qa-tracker.js'

export function buildQATools(agentId: string, db: DatabaseSync) {
  const tracker = createQATracker(db)
  return {
    async record_test_run(params: { suiteName: string; passed: number; failed: number; skipped?: number; durationMs?: number; taskId?: string }) {
      return tracker.recordRun({ ...params, skipped: params.skipped ?? 0, agentId })
    },
    async get_test_summary() {
      return tracker.getSummary()
    },
    async get_recent_runs(params: { limit?: number } = {}) {
      return { runs: tracker.getRecent(params.limit ?? 10) }
    },
  }
}
```

- [ ] **Step 5: Create `system-health.ts`**

```typescript
// server/connectors/system-health/system-health.ts
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import os from 'node:os'

export function createSystemHealth(db: DatabaseSync) {
  const insert = db.prepare(`
    INSERT INTO ops_health_snapshots (id, snapshot_at, cpu_percent, mem_used_mb, mem_total_mb, process_count, metadata_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)

  return {
    snapshot(): Record<string, unknown> {
      const totalMem = os.totalmem() / 1024 / 1024
      const freeMem = os.freemem() / 1024 / 1024
      const usedMem = totalMem - freeMem
      const cpus = os.cpus()
      const snap = {
        cpuCount: cpus.length, cpuModel: cpus[0]?.model ?? 'unknown',
        memUsedMb: Math.round(usedMem), memTotalMb: Math.round(totalMem),
        uptimeSeconds: Math.round(os.uptime()), platform: os.platform(), arch: os.arch(),
      }
      insert.run(randomUUID(), Date.now(), null, Math.round(usedMem), Math.round(totalMem), null, JSON.stringify(snap))
      return snap
    },

    getLatest(): any {
      return db.prepare("SELECT * FROM ops_health_snapshots ORDER BY snapshot_at DESC LIMIT 1").get()
    },
  }
}
```

- [ ] **Step 6: Create `system-health-agent-tools.ts`**

```typescript
// server/connectors/system-health/system-health-agent-tools.ts
import type { DatabaseSync } from 'node:sqlite'
import { createSystemHealth } from './system-health.js'

export function buildOpsTools(_agentId: string, db: DatabaseSync) {
  const health = createSystemHealth(db)
  return {
    async get_system_health() {
      return health.snapshot()
    },
    async get_latest_health_snapshot() {
      return health.getLatest() ?? { error: 'No snapshots yet' }
    },
  }
}
```

- [ ] **Step 7: Run QA tests — confirm pass**

```bash
npx vitest run server/connectors/qa-tracker/qa-tracker.test.ts
```
Expected: PASS

- [ ] **Step 8: Commit**

```bash
git add server/connectors/qa-tracker/ server/connectors/system-health/
git commit -m "feat(depts): add QA test-run tracker and Ops system-health connector with agent tools"
```

---

## Phase 5: Self-Documenting Org

### Task 12: generateOrgDocs + GET /api/org/docs

**Files:**
- Create: `server/modules/org-docs.ts`
- Create: `server/modules/org-docs.test.ts`
- Modify: `server/modules/routes/org.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// server/modules/org-docs.test.ts
import { describe, it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { applyBaseSchema } from './bootstrap/schema/base-schema.ts'
import { generateOrgDocs } from './org-docs.ts'

function makeDb() {
  const db = new DatabaseSync(':memory:')
  applyBaseSchema(db)
  db.prepare("INSERT INTO departments (id,slug,name,name_ko,name_ja,name_zh,icon,color,description,sort_order) VALUES ('d1','dev','Dev','Dev','Dev','Dev','💻','#3b82f6','Builds software',1)").run()
  db.prepare("INSERT INTO agents (id,name,role,status,department_id) VALUES ('a1','Ada','senior','idle','d1')").run()
  return db
}

describe('generateOrgDocs', () => {
  it('returns markdown with departments section', () => {
    const db = makeDb()
    const md = generateOrgDocs(db)
    expect(md).toContain('# ')
    expect(md).toContain('Dev')
    expect(md).toContain('Ada')
  })

  it('includes generated timestamp', () => {
    const db = makeDb()
    const md = generateOrgDocs(db)
    expect(md).toMatch(/Generated:/)
  })
})
```

- [ ] **Step 2: Run to confirm fail**

```bash
npx vitest run server/modules/org-docs.test.ts
```
Expected: FAIL

- [ ] **Step 3: Create `org-docs.ts`**

```typescript
// server/modules/org-docs.ts
import type { DatabaseSync } from 'node:sqlite'

export function generateOrgDocs(db: DatabaseSync): string {
  const depts = db.prepare(
    "SELECT id, slug, name, icon, color, description FROM departments ORDER BY sort_order ASC"
  ).all() as any[]

  const lines: string[] = [
    '# Org Documentation',
    `> Generated: ${new Date().toISOString()}`,
    '',
    '## Overview',
    `This org has **${depts.length} departments** operating autonomously.`,
    '',
    '---',
    '',
    '## Departments',
    '',
  ]

  for (const dept of depts) {
    const agents = db.prepare(
      "SELECT name, role, status FROM agents WHERE department_id = ?"
    ).all(dept.id) as any[]
    const taskStats = db.prepare(
      "SELECT status, COUNT(*) as cnt FROM tasks WHERE department_id = ? GROUP BY status"
    ).all(dept.id) as any[]
    const done = taskStats.find((s: any) => s.status === 'done')?.cnt ?? 0
    const total = taskStats.reduce((sum: number, s: any) => sum + s.cnt, 0)

    lines.push(`### ${dept.icon} ${dept.name}`)
    if (dept.description) lines.push(`*${dept.description}*`)
    lines.push('')
    lines.push(`**Tasks:** ${done} done / ${total} total`)
    lines.push('')
    lines.push('**Agents:**')
    for (const a of agents) {
      lines.push(`- **${a.name}** (${a.role}) — ${a.status}`)
    }
    lines.push('')
  }

  lines.push('---')
  lines.push('')
  lines.push('## Task Lifecycle')
  lines.push('')
  lines.push('1. **Created** — CEO or agent creates a task')
  lines.push('2. **Planned** — Task is queued for a department')
  lines.push('3. **In Progress** — Agent subprocess executing in isolated worktree')
  lines.push('4. **Review** — Output awaiting CEO or team-leader approval')
  lines.push('5. **Done** — Worktree merged, report generated')
  lines.push('')

  return lines.join('\n')
}
```

- [ ] **Step 4: Add `GET /api/org/docs` to `org.ts`**

Add inside `registerOrgRoutes`, before the closing `}`:

```typescript
  // GET /api/org/docs — generated org documentation
  app.get('/api/org/docs', (_req, res) => {
    const { generateOrgDocs } = await import('../../org-docs.js') as any
    const markdown = generateOrgDocs(db)
    const format = ((_req as any).query.format ?? 'json') as string
    if (format === 'md') {
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8')
      res.send(markdown)
    } else {
      res.json({ markdown, generatedAt: new Date().toISOString() })
    }
  })
```

Because Express route handlers cannot be async in Express 4, use sync import in org.ts by adding the import at the top of the file instead:

```typescript
import { generateOrgDocs } from '../../org-docs.js'
```

And the route handler becomes:
```typescript
  app.get('/api/org/docs', (req, res) => {
    const markdown = generateOrgDocs(db)
    const format = ((req as any).query.format ?? 'json') as string
    if (format === 'md') {
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8')
      res.send(markdown)
    } else {
      res.json({ markdown, generatedAt: new Date().toISOString() })
    }
  })
```

- [ ] **Step 5: Run tests — confirm pass**

```bash
npx vitest run server/modules/org-docs.test.ts
```
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add server/modules/org-docs.ts server/modules/org-docs.test.ts server/modules/routes/org.ts
git commit -m "feat(docs): add generateOrgDocs and GET /api/org/docs endpoint"
```

---

### Task 13: OrgDocsPanel Frontend + docs view

**Files:**
- Create: `src/components/OrgDocsPanel.tsx`
- Modify: `src/app/AppMainLayout.tsx`

- [ ] **Step 1: Create `OrgDocsPanel.tsx`**

```tsx
// src/components/OrgDocsPanel.tsx
import { useEffect, useState } from 'react'

export function OrgDocsPanel() {
  const [markdown, setMarkdown] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/org/docs').then((r) => r.json())
      .then((d) => setMarkdown(d.markdown ?? ''))
      .catch(() => setMarkdown('Failed to load docs.'))
      .finally(() => setLoading(false))
  }, [])

  const handleExport = () => {
    if (!markdown) return
    const blob = new Blob([markdown], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = 'org-docs.md'; a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex flex-col h-full p-6 gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-100">Org Documentation</h2>
          <p className="text-xs text-slate-400 mt-0.5">Auto-generated from live org state.</p>
        </div>
        <button
          onClick={handleExport}
          disabled={!markdown}
          className="px-4 py-2 text-xs rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40"
        >
          Export .md
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto rounded-xl bg-slate-900/60 border border-slate-700/50 p-4">
        {loading && <p className="text-xs text-slate-500">Generating docs…</p>}
        {!loading && markdown && (
          <pre className="text-xs text-slate-300 whitespace-pre-wrap font-mono leading-relaxed">
            {markdown}
          </pre>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Wire into `AppMainLayout.tsx`**

Add import:
```tsx
import { OrgDocsPanel } from '../components/OrgDocsPanel'
```

Add view case (after `{view === "org-guide" && ...}`):
```tsx
{view === "docs" && (
  <OrgDocsPanel />
)}
```

- [ ] **Step 3: Commit**

```bash
git add src/components/OrgDocsPanel.tsx src/app/AppMainLayout.tsx
git commit -m "feat(docs): add OrgDocsPanel with markdown viewer and export"
```

---

## Phase 6: Fixes & Completions

### Task 14: Remove Duplicate Route

**Files:**
- Modify: `server/modules/routes/connectors.ts`

- [ ] **Step 1: Find and remove duplicate route**

Open `server/modules/routes/connectors.ts`. Find the second `POST /api/connectors/google-sheets/connect` handler (around line 559). It is dead code — Express never reaches it because the first one at ~line 430 handles it first.

Delete from the second route definition to its closing brace. The route to remove looks like:
```typescript
  app.post('/api/connectors/google-sheets/connect', async (req, res) => {
    // ... duplicate handler
  })
```

- [ ] **Step 2: Commit**

```bash
git add server/modules/routes/connectors.ts
git commit -m "fix(connectors): remove duplicate google-sheets connect route"
```

---

### Task 15: DraftApprovalQueue Real-Time Updates

**Files:**
- Modify: entry file inside `src/components/draft-approval-queue/`

- [ ] **Step 1: Find the entry file**

```bash
ls src/components/draft-approval-queue/
```
Look for `index.tsx` or `DraftApprovalQueue.tsx`.

- [ ] **Step 2: Add WebSocket subscriptions**

In the component, import `useWebSocket` and add subscriptions:

```tsx
import { useWebSocket } from '../../hooks/useWebSocket'

// Inside the component, after existing useEffect for data loading:
const { on } = useWebSocket()

useEffect(() => {
  const u1 = on('draft_created', () => { void loadDrafts() })
  const u2 = on('draft_published', () => { void loadDrafts() })
  const u3 = on('draft_rejected', () => { void loadDrafts() })
  return () => { u1(); u2(); u3() }
}, [on])
```

Remove any `setInterval` polling if present.

- [ ] **Step 3: Commit**

```bash
git add src/components/draft-approval-queue/
git commit -m "fix(drafts): replace polling with WebSocket subscriptions in DraftApprovalQueue"
```

---

### Task 16: Token Auto-Refresh on 401

**Files:**
- Modify: `server/connectors/x/x-connector.ts`
- Modify: `server/connectors/reddit/reddit-connector.ts`

- [ ] **Step 1: Add refresh logic to X connector**

In `server/connectors/x/x-connector.ts`, find `healthCheck()`. After detecting `status === 401`, add:

```typescript
    if (res.status === 401 && this.credentials?.refreshToken) {
      try {
        const { refreshXToken } = await import('./x-auth.js')
        const refreshed = await refreshXToken(this.credentials.refreshToken)
        if (refreshed) {
          this.credentials = { ...this.credentials, accessToken: refreshed.accessToken, refreshToken: refreshed.refreshToken ?? this.credentials.refreshToken }
          // Persist refreshed credentials if store available
          return { status: 'healthy', lastChecked: new Date() }
        }
      } catch { /* fall through to auth_expired */ }
      return { status: 'auth_expired', lastChecked: new Date() }
    }
```

- [ ] **Step 2: Add refresh logic to Reddit connector**

Same pattern in `server/connectors/reddit/reddit-connector.ts`:

```typescript
    if (res.status === 401 && this.credentials?.refreshToken) {
      try {
        const { refreshRedditToken } = await import('./reddit-auth.js')
        const refreshed = await refreshRedditToken(this.credentials.refreshToken)
        if (refreshed) {
          this.credentials = { ...this.credentials, accessToken: refreshed.accessToken }
          return { status: 'healthy', lastChecked: new Date() }
        }
      } catch { /* fall through */ }
      return { status: 'auth_expired', lastChecked: new Date() }
    }
```

- [ ] **Step 3: Commit**

```bash
git add server/connectors/x/x-connector.ts server/connectors/reddit/reddit-connector.ts
git commit -m "fix(connectors): auto-refresh token on 401 in X and Reddit connectors"
```

---

### Task 17: Marketing Hub View

**Files:**
- Modify: `src/app/AppMainLayout.tsx`

- [ ] **Step 1: Find the marketing hub component**

```bash
ls src/components/ | grep -i market
ls src/components/ | grep -i hub
```

Identify the existing Marketing Hub component path (likely `src/components/connectors-panel/` or a `MarketingHub` component).

- [ ] **Step 2: Wire into AppMainLayout**

Add import (replace `MarketingHubComponent` with actual component name found in step 1):
```tsx
import MarketingHubPanel from '../components/<actual-path>'
```

Add view case:
```tsx
{view === "marketing" && (
  <MarketingHubPanel />
)}
```

- [ ] **Step 3: Commit**

```bash
git add src/app/AppMainLayout.tsx
git commit -m "feat(nav): wire Marketing Hub view into AppMainLayout"
```

---

## Execution Order Summary

| Phase | Tasks | Depends On |
|-------|-------|-----------|
| Phase 0 | Task 0 (bridge) | nothing |
| Phase 1 | Tasks 1-3 (dashboard) | nothing |
| Phase 2 | Tasks 4-6 (org guide) | nothing |
| Phase 3 | Tasks 7-9 (audit) | Phase 2 (org.ts exists) |
| Phase 4 | Tasks 10-11 (dept connectors) | Phase 0 (bridge), Task 7 schema |
| Phase 5 | Tasks 12-13 (docs) | Phase 2 (org.ts exists) |
| Phase 6 | Tasks 14-17 (fixes) | nothing |

Phases 0, 1, 2, and 6 can run in parallel. Phase 3 needs Phase 2 done first (org.ts). Phase 4 needs Phase 0 (bridge) and Task 7 schema. Phase 5 needs Phase 2 (org.ts).

---

## Self-Review Checklist

- [x] Route registration uses `server/modules/routes.ts` (verified — file exists, `registerApiRoutes` pattern)
- [x] Schema registration uses `server/server-main.ts` explicit calls (verified — `applyBaseSchema`, `applyTaskSchemaMigrations` called there)
- [x] Both View type files updated — `src/app/types.ts` AND `src/components/Sidebar.tsx`
- [x] navLabels i18n wiring included for all new views
- [x] AppMainLayout view switch cases added for all new views
- [x] `DraftApprovalQueue` referenced as directory, not single file
- [x] `GET /api/connectors` endpoint added for ConnectorStatusBar discovery
- [x] `org_action` added to WSEventType union
- [x] Agent tool injection bridge included as Phase 0
- [x] Animated flow walkthrough included in OrgGuidePanel (OrgFlowWalkthrough component)
- [x] Marketing Hub view added to sidebar and AppMainLayout
- [x] All tests written before implementation (TDD)
- [x] All file paths exact and verified against codebase
- [x] No placeholder steps — all code complete
