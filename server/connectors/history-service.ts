// server/connectors/history-service.ts
import type { DatabaseSync } from 'node:sqlite'
import { connectorRegistry } from './registry.js'
import type { SheetsConnector } from './google-sheets/sheets-connector.js'

export interface HistoryItem {
  platform: string
  content: string
  publishedAt: string
  status?: string
  rejectionReason?: string
}

export class RecentHistoryService {
  constructor(private db: DatabaseSync) {}

  async getLocalHistory(limit = 5): Promise<HistoryItem[]> {
    const items: HistoryItem[] = []

    // 1. Get from Connector Drafts (Approved/Published)
    const draftRows = this.db.prepare(`
      SELECT platform, content, published_at, status, rejection_reason
      FROM connector_drafts
      WHERE status IN ('published', 'rejected')
      ORDER BY updated_at DESC
      LIMIT ?
    `).all(limit) as any[]

    for (const r of draftRows) {
      items.push({
        platform: r.platform,
        content: r.content,
        publishedAt: r.published_at ? new Date(r.published_at).toISOString() : new Date().toISOString(),
        status: r.status,
        rejectionReason: r.rejection_reason,
      })
    }

    // 2. Get from Local Marketing Archive (New Social Hub)
    try {
      const archiveRows = this.db.prepare(`
        SELECT platform, content, timestamp
        FROM marketing_posts_archive
        ORDER BY timestamp DESC
        LIMIT ?
      `).all(limit) as any[]

      for (const r of archiveRows) {
        items.push({
          platform: r.platform,
          content: r.content,
          publishedAt: r.timestamp,
          status: 'published'
        })
      }
    } catch (e) {
      // Table might not exist yet if migration hasn't run
    }

    return items.sort((a, b) => {
      const timeA = new Date(a.publishedAt).getTime() || 0
      const timeB = new Date(b.publishedAt).getTime() || 0
      return timeB - timeA
    }).slice(0, limit)
  }

  async getSheetsHistory(limit = 5): Promise<HistoryItem[]> {
    try {
      if (!connectorRegistry.isConnected('google-sheets')) return []
      const connector = connectorRegistry.get('google-sheets') as SheetsConnector
      const reader = connector.getReader()
      
      const items: HistoryItem[] = []

      // Resilient fetch for each tab
      const fetchTab = async (tabName: string, platform: string) => {
        try {
          const result = await reader.getRange(tabName, `A2:E${limit + 1}`)
          for (const row of result.rows || []) {
            if (row[3]) items.push({ platform, content: row[3], publishedAt: row[0] })
          }
        } catch (err) {
          // Fail silently if tab is missing or unreadable
          console.log(`[RecentHistoryService] Tab "${tabName}" not found in Sheets, skipping...`)
        }
      }

      await Promise.all([
        fetchTab('X Posts', 'x'),
        fetchTab('Reddit Posts', 'reddit')
      ])

      return items.sort((a, b) => {
        const timeA = new Date(a.publishedAt).getTime() || 0
        const timeB = new Date(b.publishedAt).getTime() || 0
        return timeB - timeA
      }).slice(0, limit)
    } catch (err) {
      console.warn('[RecentHistoryService] Sheets history fetch failed:', err)
      return []
    }
  }

  async getCombinedHistory(limit = 10): Promise<HistoryItem[]> {
    const [local, sheets] = await Promise.all([
      this.getLocalHistory(limit),
      this.getSheetsHistory(limit)
    ])
    return [...local, ...sheets]
      .sort((a, b) => {
        const timeA = new Date(a.publishedAt).getTime() || 0
        const timeB = new Date(b.publishedAt).getTime() || 0
        return timeB - timeA
      })
      .slice(0, limit)
  }
}

export class ContextSlicer {
  static format(history: HistoryItem[]): string {
    if (history.length === 0) return ''

    const lines = history.map(item => {
      const date = item.publishedAt.split('T')[0]
      const snippet = item.content.length > 150 ? item.content.slice(0, 147) + '...' : item.content
      const statusLabel = item.status === 'rejected' ? 'REJECTED' : item.platform.toUpperCase()
      const reason = item.rejectionReason ? ` (Reason: ${item.rejectionReason})` : ''
      return `[${statusLabel}] (${date}): ${snippet}${reason}`
    })

    return [
      '',
      '## RECENT SOCIAL MEDIA CONTEXT',
      'Review the following recent posts to ensure variety in topics and tone.',
      ...lines,
      '',
    ].join('\n')
  }
}
