// server/connectors/inbound-router.ts
import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import type { InboundEvent } from './types.js'

export interface InboundRouterDeps {
  db: DatabaseSync
  broadcast: (type: string, payload: any) => void
  getMarketingDeptId: () => string
  getScoutAgentId: () => string
  getBuzzAgentId: () => string
  onSheetsLog?: (event: InboundEvent, taskId: string) => Promise<void>
}

export function createInboundRouter(deps: InboundRouterDeps) {
  return {
    async route(event: InboundEvent): Promise<void> {
      // 1. Dedup
      const existing = deps.db.prepare(
        'SELECT task_id FROM connector_inbound_events WHERE platform = ? AND id = ?'
      ).get(event.platform, event.id) as { task_id: string | null } | undefined

      if (existing?.task_id) return

      // 2. Persist event
      deps.db.prepare(`
        INSERT INTO connector_inbound_events (id, platform, type, author, content, url, metadata_json, received_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(platform, id) DO NOTHING
      `).run(
        event.id,
        event.platform,
        event.type,
        event.author,
        event.content,
        event.url ?? null,
        JSON.stringify(event.metadata),
        event.receivedAt.getTime()
      )

      // 3. Create Task
      const taskId = randomUUID()
      const title = `[${event.platform.toUpperCase()}] ${event.type} from @${event.author}`
      const deptId = deps.getMarketingDeptId()
      const agentId = (event.type === 'dm' || event.type === 'mention' || event.type === 'keyword_match') 
        ? deps.getScoutAgentId() 
        : deps.getBuzzAgentId()

      deps.db.prepare(`
        INSERT INTO tasks (id, title, description, department_id, assigned_agent_id, status, source, source_platform, source_event_id, source_url, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'inbox', 'connector', ?, ?, ?, ?, ?)
      `).run(
        taskId,
        title,
        event.content,
        deptId,
        agentId,
        event.platform,
        event.id,
        event.url ?? null,
        Date.now(),
        Date.now()
      )

      // 4. Link task to event
      deps.db.prepare(
        'UPDATE connector_inbound_events SET task_id = ? WHERE platform = ? AND id = ?'
      ).run(taskId, event.platform, event.id)

      // 5. Broadcast
      const task = deps.db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId)
      deps.broadcast('task_update', { task })
      deps.broadcast('connector_event', { event, taskId })

      // 6. Log to Sheets (async)
      if (deps.onSheetsLog) {
        void deps.onSheetsLog(event, taskId).catch(err => console.error('[InboundRouter] Sheets log failed:', err))
      }

      // 7. Growth Intelligence (Sentiment & Leads)
      void (async () => {
        try {
          const { GrowthService } = await import('./growth-service.js')
          const { AnalyticsService } = await import('./analytics-service.js')
          const growth = new GrowthService(deps.db)
          await growth.processInboundEvent(event.id, event.platform)
          
          // Auto-reply for positive sentiment
          const analytics = new AnalyticsService(deps.db)
          const updatedEvent = deps.db.prepare('SELECT * FROM connector_inbound_events WHERE id = ? AND platform = ?').get(event.id, event.platform)
          if (updatedEvent) {
            await analytics.runAutoReplyCheck(updatedEvent)
          }
        } catch (err) {
          console.error('[InboundRouter] Growth processing failed:', err)
        }
      })()
    }
  }
}
