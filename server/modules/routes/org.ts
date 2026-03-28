// server/modules/routes/org.ts
import type { RuntimeContext } from '../../types/runtime-context.ts'
import { connectorRegistry } from '../../connectors/registry.js'
import { generateOrgDocs } from '../org-docs.js'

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
      "SELECT id, name, role, status FROM agents WHERE department_id = ?"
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

  // GET /api/org/actions — recent org-wide action log
  app.get('/api/org/actions', (req, res) => {
    const limit = Math.min(Number((req as any).query.limit ?? 50), 200)
    const rows = db.prepare(
      "SELECT * FROM org_action_log ORDER BY created_at DESC LIMIT ?"
    ).all(limit)
    res.json({ actions: rows, total: (db.prepare("SELECT COUNT(*) as cnt FROM org_action_log").get() as any).cnt })
  })

  // GET /api/org/docs — generated org documentation
  app.get('/api/org/docs', (_req, res) => {
    try {
      const markdown = generateOrgDocs(db)
      res.json({ markdown, generatedAt: new Date().toISOString() })
    } catch (err) {
      res.status(500).json({ error: String(err) })
    }
  })
}
