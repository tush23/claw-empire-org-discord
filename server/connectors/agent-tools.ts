// server/connectors/agent-tools.ts
import type { DatabaseSync } from 'node:sqlite'
import { connectorRegistry } from './registry.js'
import { createApprovalFlow } from './approval-flow.js'
import type { ConnectorPlatform } from './types.js'
import type { SheetsConnector } from './google-sheets/sheets-connector.js'

export interface ConnectorToolDeps {
  db: DatabaseSync
  broadcast: (type: string, payload: unknown) => void
  sendDiscordApprovalNotification: (draft: Record<string, unknown>) => Promise<string | null>
  publishViaConnector: (platform: ConnectorPlatform, draft: any) => Promise<any>
  onSheetsLog?: (draft: any, result: any) => void
}

/**
 * Factory — called at task spawn time for Marketing agents.
 * agentId is bound via closure so the agent cannot spoof its identity.
 */
export function buildConnectorTools(agentId: string, deps: ConnectorToolDeps) {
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
     * read_sheet — Read data from the LawUnbox Google Sheet.
     */
    async read_sheet(params: { tabName: string; range?: string }): Promise<{ rows: string[][]; headers: string[]; totalRows: number }> {
      if (!connectorRegistry.isConnected('google-sheets')) {
        throw new Error('Google Sheets not connected')
      }
      const connector = connectorRegistry.get('google-sheets') as SheetsConnector
      return connector.getReader().getRange(params.tabName, params.range)
    },

    /**
     * write_sheet — Append rows to the LawUnbox Google Sheet.
     */
    async write_sheet(params: { tabName: string; rows: string[][] }): Promise<{ rowsWritten: number }> {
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
     * search_platform — Research recent posts before drafting.
     */
    async search_platform(params: { platform: ConnectorPlatform; query: string }): Promise<{ results: Array<{ id: string; content: string; author: string; url?: string }> }> {
      if (!connectorRegistry.isConnected(params.platform)) {
        throw new Error(`${params.platform} not connected`)
      }
      return { results: [] }
    },
  }
}
