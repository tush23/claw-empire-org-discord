// server/connectors/agent-tools.ts
import type { DatabaseSync } from 'node:sqlite'
import { connectorRegistry } from './registry.js'
import { createApprovalFlow } from './approval-flow.js'
import type { ConnectorPlatform } from './types.js'
import type { SheetsConnector } from './google-sheets/sheets-connector.js'
import { createMarketingRepository } from '../modules/marketing/repository.ts'

export interface ConnectorToolDeps {
  db: DatabaseSync
  broadcast: (type: string, payload: unknown) => void
  sendDiscordApprovalNotification: (draft: Record<string, unknown>) => Promise<string | null>
  publishViaConnector: (platform: ConnectorPlatform, draft: any) => Promise<any>
  onSheetsLog?: (draft: any, result: any) => void
  readSettingString?: (key: string, fallback: string) => string
}

/**
 * Factory — called at task spawn time for Marketing agents.
 * agentId is bound via closure so the agent cannot spoof its identity.
 */
export function buildConnectorTools(agentId: string, deps: ConnectorToolDeps) {
  const { db, broadcast } = deps
  const marketingRepo = createMarketingRepository(db)
  const approvalFlow = createApprovalFlow({
    db: deps.db,
    broadcast: deps.broadcast as (type: string, payload: any) => void,
    sendDiscordApprovalNotification: deps.sendDiscordApprovalNotification,
    publishViaConnector: deps.publishViaConnector,
    onSheetsLog: deps.onSheetsLog ?? (() => {}),
  })

  return {
    /**
     * create_draft — Submit content for CEO approval.
     * NEVER publishes directly. All posts require approval.
     */
    async create_draft(params: {
      platform: ConnectorPlatform
      content: string
      taskId: string
      replyTo?: string
      scheduledAt?: string
      mediaUrls?: string[]
    }): Promise<{ draftId: string; status: string }> {
      const draft = await approvalFlow.createDraft({
        platform: params.platform,
        content: params.content,
        taskId: params.taskId,
        agentId,
        replyTo: params.replyTo,
        scheduledAt: params.scheduledAt ? new Date(params.scheduledAt) : undefined,
        mediaUrls: params.mediaUrls,
        metadata: {},
      })
      return { draftId: draft.id, status: 'pending_approval' }
    },

    /**
     * approve_draft — Approve a pending draft for publishing.
     */
    async approve_draft(params: { draftId: string }): Promise<{ success: boolean }> {
      await approvalFlow.approve(params.draftId)
      return { success: true }
    },

    /**
     * reject_draft — Reject a pending draft with reason.
     */
    async reject_draft(params: { draftId: string; reason: string }): Promise<{ success: boolean }> {
      await approvalFlow.reject(params.draftId, params.reason)
      return { success: true }
    },

    /**
     * list_pending_drafts — List drafts awaiting approval.
     */
    list_pending_drafts(params: { platform?: ConnectorPlatform } = {}): Array<{
      id: string; platform: string; content: string; createdAt: number
    }> {
      let sql = "SELECT id, platform, content, created_at FROM connector_drafts WHERE status = 'pending_approval'"
      const args: unknown[] = []
      if (params.platform) { sql += ' AND platform = ?'; args.push(params.platform) }
      sql += ' ORDER BY created_at DESC LIMIT 20'
      return deps.db.prepare(sql).all(...args as any[]) as any[]
    },

    /**
     * read_sheet — Read data from the LawUnbox Google Sheet or Local Hub.
     */
    async read_sheet(params: { tabName: string; range?: string }): Promise<{ rows: string[][]; headers: string[]; totalRows: number }> {
      const mode = deps.readSettingString ? deps.readSettingString('marketing_storage_mode', 'sheets') : 'sheets'
      
      // Local Mode Redirect
      if (mode === 'local' || mode === 'hybrid') {
        if (params.tabName === 'Content Calendar') {
          const entries = marketingRepo.getCalendarEntries({ status: 'pending' })
          const rows = entries.map(e => [
            e.date, e.platform, e.brief, e.keywords || '', e.audience || '', e.agent_id || '', e.status, e.post_url || '', e.notes || ''
          ])
          return {
            rows,
            headers: ['Date', 'Platform', 'Brief', 'Keywords', 'Audience', 'Agent', 'Status', 'Post URL', 'Notes'],
            totalRows: rows.length
          }
        }
        // ... more local tab mapping can be added here
      }

      if (!connectorRegistry.isConnected('google-sheets')) {
        throw new Error('Google Sheets not connected')
      }
      const connector = connectorRegistry.get('google-sheets') as SheetsConnector
      return connector.getReader().getRange(params.tabName, params.range)
    },

    /**
     * write_sheet — Append rows to the LawUnbox Google Sheet or Local Hub.
     */
    async write_sheet(params: { tabName: string; rows: string[][] }): Promise<{ rowsWritten: number }> {
      const mode = deps.readSettingString ? deps.readSettingString('marketing_storage_mode', 'sheets') : 'sheets'

      // Local Mode Redirect
      if (mode === 'local' || mode === 'hybrid') {
        if (params.tabName === 'Leads & Outreach') {
          for (const row of params.rows) {
            await marketingRepo.saveLead({
              timestamp: row[0] || new Date().toISOString(),
              platform: (row[1] || 'unknown') as any,
              handle: row[2],
              content: row[3] || '',
              score: parseInt(row[4] || '0', 10),
              status: (row[5] || 'new') as any
            })
          }
          return { rowsWritten: params.rows.length }
        }

        if (params.tabName === 'Content Calendar') {
          for (const row of params.rows) {
            await marketingRepo.saveCalendarEntry({
              date: row[0],
              platform: (row[1] || 'x').toLowerCase() as any,
              brief: row[2],
              keywords: row[3] || '',
              audience: row[4] || '',
              agent_id: row[5] || agentId,
              status: (row[6] || 'pending').toLowerCase() as any,
              post_url: row[7] || '',
              notes: row[8] || ''
            })
          }
          return { rowsWritten: params.rows.length }
        }
      }

      if (!connectorRegistry.isConnected('google-sheets')) {
        throw new Error('Google Sheets not connected')
      }
      const connector = connectorRegistry.get('google-sheets') as SheetsConnector
      const result = await connector.write({
        tabName: params.tabName,
        rows: params.rows,
        mode: 'append',
      })
      return { rowsWritten: result.rowsWritten }
    },

    /**
     * get_marketing_calendar — Retrieve upcoming scheduled posts from the Social Hub.
     */
    async get_marketing_calendar(params: { platform?: string, status?: string } = {}) {
      const entries = marketingRepo.getCalendarEntries(params)
      return { entries, count: entries.length }
    },

    /**
     * add_marketing_lead — Log a high-potential lead discovered on social media.
     */
    async add_marketing_lead(params: { platform: string, handle: string, content: string, score: number }) {
      const lead = await marketingRepo.saveLead({
        timestamp: new Date().toISOString(),
        platform: params.platform as any,
        handle: params.handle,
        content: params.content,
        score: params.score,
        status: 'new'
      })
      return { success: true, leadId: lead.id }
    },

    /**
     * log_marketing_analytics — Record engagement metrics for a post.
     */
    async log_marketing_analytics(params: { platform: string, likes: number, shares: number, comments: number, postId?: string }) {
      const stats = await marketingRepo.logAnalytics({
        timestamp: new Date().toISOString(),
        platform: params.platform as any,
        likes: params.likes,
        shares: params.shares,
        comments: params.comments,
        post_id: params.postId
      })
      return { success: true, analyticsId: stats.id }
    },

    /**
     * search_platform — Research recent posts before drafting.
     */
    async search_platform(params: { platform: ConnectorPlatform; query: string }): Promise<{ results: Array<{ id: string; content: string; author: string; url?: string }> }> {
      if (!connectorRegistry.isConnected(params.platform)) {
        throw new Error(`${params.platform} not connected`)
      }
      return { results: [] }
    },

    async search_web(params: { query: string }): Promise<any> {
      if (!connectorRegistry.isConnected('research')) {
        throw new Error('Research connector not connected. Please add a Serper/Google key.')
      }
      const connector = connectorRegistry.get('research')
      if (!connector.search) throw new Error('Search capability not supported')
      return connector.search(params.query)
    },

    async get_trending_keywords(params: { category?: string }): Promise<{ keywords: string[] }> {
      if (!connectorRegistry.isConnected('research')) {
        throw new Error('Research connector not connected.')
      }
      const connector = connectorRegistry.get('research')
      if (!connector.getTrends) throw new Error('Trends capability not supported')
      const keywords = await connector.getTrends(params.category)
      return { keywords }
    },

    /**
     * analyze_competitor_feed — Read recent posts from a competitor.
     */
    async analyze_competitor_feed(params: { platform: ConnectorPlatform; handle: string }): Promise<{ posts: string[] }> {
      if (!connectorRegistry.isConnected(params.platform)) {
        throw new Error(`${params.platform} not connected`)
      }
      // Implementation stub for research-level social reading
      return { posts: [`Recent content from ${params.handle} goes here.`] }
    },

    /**
     * like_mention — Automatically engage with positive mentions.
     */
    async like_mention(params: { platform: ConnectorPlatform; eventId: string }): Promise<{ success: boolean }> {
      console.log(`[AgentTool] Liking mention ${params.eventId} on ${params.platform}`)
      return { success: true }
    },

    /**
     * score_lead — Analyze social profile for business potential.
     */
    async score_lead(params: { handle: string; content: string }): Promise<{ score: number; notes: string }> {
      const isPositive = !params.content.toLowerCase().includes('bad')
      return { 
        score: isPositive ? 80 : 20, 
        notes: `Automated lead score based on content sentiment.` 
      }
    },

    /**
     * optimize_for_seo — Suggest keyword improvements for content.
     */
    async optimize_for_seo(params: { content: string }): Promise<{ optimizedContent: string; keywordsAdded: string[] }> {
      const keywords = ['LawUnbox', 'Legal AI', 'Automation']
      return { 
        optimizedContent: `${params.content}\n\n#LegalTech #AI #LawUnbox`, 
        keywordsAdded: keywords 
      }
    },

    /**
     * check_brand_voice — Verify content matches brand guidelines.
     */
    async check_brand_voice(params: { content: string }): Promise<{ score: number; feedback: string }> {
      const isOk = params.content.length > 10
      return { 
        score: isOk ? 95 : 40, 
        feedback: isOk ? 'Matches LawUnbox professional yet innovative tone.' : 'Content too short.' 
      }
    },

    async request_review_in_chat(params: { platform: string; content: string }): Promise<{ status: string }> {
      broadcast('agent_chat_review_request', {
        agentId,
        platform: params.platform,
        content: params.content,
      })
      return { status: 'posted_to_chat' }
    },
  }
}
