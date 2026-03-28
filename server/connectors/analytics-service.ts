// server/connectors/analytics-service.ts
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { connectorRegistry } from './registry.js'
import type { StoredDraft } from './types.js'

export class AnalyticsService {
  constructor(private db: DatabaseSync) {}

  async scrapeAllActiveMetrics(): Promise<number> {
    // 1. Find all published drafts from the last 30 days
    const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000)
    const drafts = this.db.prepare(`
      SELECT * FROM connector_drafts 
      WHERE status = 'published' 
      AND platform_post_id IS NOT NULL
      AND published_at > ?
    `).all(thirtyDaysAgo) as unknown as StoredDraft[]

    let updatedCount = 0

    for (const draft of drafts) {
      try {
        if (!connectorRegistry.isConnected(draft.platform)) continue
        const connector = connectorRegistry.get(draft.platform)
        if (!connector.getMetrics) continue

        const metrics = await connector.getMetrics(draft.platform_post_id!)
        
        // 2. Save snapshot to DB
        this.db.prepare(`
        INSERT INTO connector_metrics_history (id, draft_id, platform_post_id, likes, shares, comments, impressions, captured_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
        randomUUID(),
        draft.id,
        draft.platform_post_id,
        metrics.likes,
        metrics.shares,
        metrics.comments,
        metrics.impressions ?? 0,
        Date.now()
        )

        // 3. Log to Google Sheets
        if (connectorRegistry.isConnected('google-sheets')) {
        const sheets = connectorRegistry.get('google-sheets') as import('./google-sheets/sheets-connector.js').SheetsConnector
        sheets.getWriter().logMetricSnapshot(draft.platform, metrics)
        }

        updatedCount++

      } catch (err) {
        console.error(`[AnalyticsService] Failed to scrape metrics for draft ${draft.id}:`, err)
      }
    }

    return updatedCount
  }

  getAnalyticsSummary() {
    return this.db.prepare(`
      SELECT 
        platform,
        COUNT(DISTINCT draft_id) as total_posts,
        SUM(likes) as total_likes,
        SUM(shares) as total_shares,
        SUM(comments) as total_comments
      FROM (
        SELECT h.*, d.platform
        FROM connector_metrics_history h
        JOIN connector_drafts d ON h.draft_id = d.id
        WHERE h.id IN (
          SELECT id FROM connector_metrics_history 
          GROUP BY draft_id 
          HAVING captured_at = MAX(captured_at)
        )
      )
      GROUP BY platform
    `).all()
  }

  async runAutoReplyCheck(event: any): Promise<void> {
    // Phase 6 logic: if sentiment is positive and platform is X, draft a thank you.
    const metadata = JSON.parse(event.metadata_json || '{}')
    if (metadata.sentiment === 'positive' && event.platform === 'x') {
      const { createApprovalFlow } = await import('./approval-flow.js')
      const flow = createApprovalFlow({
        db: this.db,
        broadcast: () => {}, // Background task
        sendDiscordApprovalNotification: async () => null,
        publishViaConnector: async () => ({} as any),
        onSheetsLog: () => {}
      })

      await flow.createDraft({
        platform: 'x',
        content: `@${event.author} Thank you for the positive feedback! We're glad you're part of the LawUnbox community.`,
        replyTo: event.id,
        taskId: 'auto_engagement_task',
        agentId: 'auto_responder',
        metadata: { source_event: event.id }
      })
    }
  }
}
