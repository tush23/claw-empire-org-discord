// server/connectors/google-sheets/calendar-cron.ts
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { connectorRegistry } from '../registry.js'
import type { SheetsConnector } from './sheets-connector.js'

const MS_PER_HOUR = 60 * 60 * 1000

export interface CalendarCronDeps {
  db: DatabaseSync
  broadcast: (type: string, payload: any) => void
  getMarketingDeptId: () => string | null
  getBuzzAgentId: () => string | null
}

export function startCalendarCron(deps: CalendarCronDeps): void {
  const run = async () => {
    if (!connectorRegistry.isConnected('google-sheets')) return

    const deptId = deps.getMarketingDeptId()
    const buzzId = deps.getBuzzAgentId()
    if (!deptId || !buzzId) return

    try {
      const connector = connectorRegistry.get('google-sheets') as SheetsConnector
      const rows = await connector.getReader().getContentCalendar()

      for (const row of rows) {
        const existingTask = deps.db.prepare(
          "SELECT id FROM tasks WHERE source = 'connector' AND source_event_id = ?"
        ).get(`calendar:${row.rowIndex}`) as { id: string } | undefined

        if (existingTask) continue

        const taskId = randomUUID()
        const nowMs = Date.now()
        const platformStr = row.platform || 'unknown'
        const brief = row.contentBrief || 'No brief provided'

        deps.db.prepare(`
          INSERT INTO tasks
            (id, title, description, department_id, assigned_agent_id, status, task_type,
             workflow_pack_key, source, source_platform, source_event_id, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, 'inbox', 'general', 'development', 'connector', ?, ?, ?, ?)
        `).run(
          taskId,
          `[${platformStr}] ${brief.slice(0, 80)}`,
          [
            `Content calendar task from Google Sheets row ${row.rowIndex}.`,
            `Platform: ${platformStr}`,
            `Brief: ${brief}`,
            row.keywords ? `Keywords: ${row.keywords}` : '',
            row.targetAudience ? `Target audience: ${row.targetAudience}` : '',
            row.notes ? `Notes: ${row.notes}` : '',
            '',
            'Steps:',
            '1. Research the topic and any recent posts on ' + platformStr,
            '2. Use create_draft() to submit content for approval',
            '3. Use write_sheet("Content Calendar") to update row status after approval',
          ].filter(Boolean).join('\n'),
          deptId,
          buzzId,
          platformStr,
          `calendar:${row.rowIndex}`,
          nowMs,
          nowMs,
        )

        const task = deps.db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId)
        deps.broadcast('task_update', { task })

        // Mark row as In Progress in the sheet
        try {
          await connector.getWriter().updateCalendarRowStatus(row.rowIndex, 'In Progress')
        } catch (err) {
          console.error(`[CalendarCron] Failed to update sheet row ${row.rowIndex}:`, err)
        }
      }
    } catch (err) {
      console.error('[CalendarCron] Error processing calendar:', err)
    }
  }

  // Run immediately (but after 5s to let connectors bootstrap), then every hour
  setTimeout(() => void run(), 5_000)
  setInterval(() => void run(), MS_PER_HOUR)
}
