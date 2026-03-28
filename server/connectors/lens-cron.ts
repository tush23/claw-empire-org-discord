// server/connectors/lens-cron.ts
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'

const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000

export interface LensCronDeps {
  db: DatabaseSync
  broadcast: (type: string, payload: any) => void
  getMarketingDeptId: () => string | null
  getLensAgentId: () => string | null
}

export function startLensCron(deps: LensCronDeps): void {
  const run = () => {
    const deptId = deps.getMarketingDeptId()
    const lensId = deps.getLensAgentId()
    if (!deptId || !lensId) {
        console.warn('[LensCron] Missing deptId or lensId, skipping task creation.')
        return
    }

    const weekOf = new Date().toISOString().slice(0, 10)

    // Skip if a weekly analytics task already exists for this week
    const existing = deps.db.prepare(
      "SELECT id FROM tasks WHERE source = 'connector' AND title LIKE ? LIMIT 1"
    ).get(`%week of ${weekOf}%`) as { id: string } | undefined
    if (existing) return

    const taskId = randomUUID()
    const nowMs = Date.now()

    deps.db.prepare(`
      INSERT INTO tasks
        (id, title, description, department_id, assigned_agent_id, status, task_type,
         workflow_pack_key, source, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'inbox', 'general', 'development', 'connector', ?, ?)
    `).run(
      taskId,
      `Weekly Analytics Report — week of ${weekOf}`,
      [
        'Generate weekly performance summary for LawUnbox social media.',
        'Steps:',
        '1. read_sheet("X Posts") — aggregate likes, retweets, impressions for last 7 days',
        '2. read_sheet("Reddit Posts") — aggregate upvotes, comments for last 7 days',
        '3. read_sheet("Inbound Events") — count DMs, mentions, keyword hits by platform',
        '4. write_sheet("Analytics") — append aggregated rows with period=weekly',
        '5. write_sheet("Dashboard") — update summary metrics section',
      ].join('\n'),
      deptId,
      lensId,
      nowMs,
      nowMs,
    )

    const task = deps.db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId)
    deps.broadcast('task_update', { task })
    deps.broadcast('calendar_task_created', { taskId, calendarRowId: null })
  }

  // Run immediately on first boot to ensure we have a task
  run()
  setInterval(run, MS_PER_WEEK)
}
