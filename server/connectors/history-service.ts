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
    const rows = this.db.prepare(`
      SELECT platform, content, published_at, status, rejection_reason
      FROM connector_drafts
      WHERE status IN ('published', 'rejected')
      ORDER BY updated_at DESC
      LIMIT ?
    `).all(limit) as any[]

    return rows.map(r => ({
      platform: r.platform,
      content: r.content,
      publishedAt: r.published_at ? new Date(r.published_at).toISOString() : new Date().toISOString(),
      status: r.status,
      rejectionReason: r.rejection_reason,
    }))
  }

  async getSheetsHistory(limit = 5): Promise<HistoryItem[]> {
    try {
      if (!connectorRegistry.isConnected('google-sheets')) return []
      const connector = connectorRegistry.get('google-sheets') as SheetsConnector
      const xPosts = await connector.getReader().getRange('X Posts', `A2:E${limit + 1}`)
      const redditPosts = await connector.getReader().getRange('Reddit Posts', `A2:E${limit + 1}`)

      const items: HistoryItem[] = []
      // Assuming columns: [Timestamp, Agent, Task, Content, URL, ...]
      for (const row of xPosts.rows || []) {
        if (row[3]) items.push({ platform: 'x', content: row[3], publishedAt: row[0] })
      }
      for (const row of redditPosts.rows || []) {
        if (row[3]) items.push({ platform: 'reddit', content: row[3], publishedAt: row[0] })
      }
      return items.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()).slice(0, limit)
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
      .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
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
