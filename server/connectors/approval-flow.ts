// server/connectors/approval-flow.ts
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { ConnectorPlatform, ContentDraft, PublishResult } from './types.js'
import { withRetry } from './retry.js'

export interface ApprovalFlowDeps {
  db: DatabaseSync
  broadcast: (type: string, payload: any) => void
  sendDiscordApprovalNotification: (draft: any) => Promise<string | null>
  publishViaConnector: (platform: ConnectorPlatform, draft: ContentDraft) => Promise<PublishResult>
  onSheetsLog: (draft: any, result: PublishResult) => void
}

export interface StoredDraftInput {
  platform: ConnectorPlatform
  content: string
  taskId: string
  agentId: string
  replyTo?: string
  scheduledAt?: Date
  mediaUrls?: string[]
  metadata: Record<string, unknown>
  discordChannelId?: string
}

interface StoredDraftRow {
  id: string
  task_id: string | null
  agent_id: string | null
  platform: string
  content: string
  status: string
  discord_message_id: string | null
  discord_channel_id: string | null
  scheduled_at: number | null
  rejection_reason: string | null
  platform_post_id: string | null
  platform_post_url: string | null
}

export function createApprovalFlow(deps: ApprovalFlowDeps) {
  async function createDraft(input: StoredDraftInput): Promise<{ id: string } & StoredDraftInput> {
    const id = randomUUID()
    const nowMs = Date.now()
    deps.db.prepare(`
      INSERT INTO connector_drafts
        (id, task_id, agent_id, platform, content, media_urls_json, reply_to_id, scheduled_at, status, discord_channel_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_approval', ?, ?, ?)
    `).run(
      id, input.taskId, input.agentId, input.platform, input.content,
      JSON.stringify(input.mediaUrls ?? []),
      input.replyTo ?? null,
      input.scheduledAt ? input.scheduledAt.getTime() : null,
      input.discordChannelId ?? null,
      nowMs, nowMs,
    )

    const draft = { id, ...input }
    deps.broadcast('draft_created', { draft })

    // Discord notification (non-blocking)
    void deps.sendDiscordApprovalNotification(draft).then(msgId => {
      if (msgId) {
        deps.db.prepare('UPDATE connector_drafts SET discord_message_id = ? WHERE id = ?').run(msgId, id)
      }
    }).catch(err => console.error('[ApprovalFlow] Discord notify failed:', err))

    return draft
  }

  async function approve(draftId: string): Promise<void> {
    // Atomic update — prevents double-publish on concurrent approve calls
    const nowMs = Date.now()
    const result = deps.db.prepare(`
      UPDATE connector_drafts
      SET status = 'approved', updated_at = ?
      WHERE id = ? AND status = 'pending_approval'
    `).run(nowMs, draftId)

    if ((result as { changes: number }).changes === 0) return // already actioned — no-op

    const row = deps.db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(draftId) as unknown as StoredDraftRow
    if (!row) return

    // Scheduled publish?
    if (row.scheduled_at && row.scheduled_at > Date.now()) {
      deps.db.prepare('INSERT INTO connector_publish_queue (draft_id, platform, scheduled_after) VALUES (?, ?, ?)').run(
        draftId, row.platform, row.scheduled_at
      )
      return
    }

    await publish(row)
  }

  async function publish(row: StoredDraftRow): Promise<void> {
    const draft: ContentDraft = {
      id: row.id,
      platform: row.platform as ConnectorPlatform,
      agentId: row.agent_id ?? '',
      taskId: row.task_id ?? '',
      content: row.content,
      metadata: {},
    }

    let result: PublishResult
    try {
      result = await withRetry(
        () => deps.publishViaConnector(draft.platform, draft),
        { maxAttempts: 3, backoffMs: 2000, backoffMultiplier: 2 }
      )
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      deps.db.prepare(`UPDATE connector_drafts SET status = 'failed', updated_at = ? WHERE id = ?`).run(Date.now(), row.id)
      deps.broadcast('draft_failed', { draftId: row.id, platform: row.platform, errorMessage: msg })
      return
    }

    const nowMs = Date.now()
    deps.db.prepare(`
      UPDATE connector_drafts
      SET status = 'published', platform_post_id = ?, platform_post_url = ?, published_at = ?, updated_at = ?
      WHERE id = ?
    `).run(result.platformPostId, result.platformPostUrl, nowMs, nowMs, row.id)

    if (row.task_id) {
      deps.db.prepare(`UPDATE tasks SET status = 'done', result = ?, updated_at = ? WHERE id = ?`)
        .run(`Published: ${result.platformPostUrl}`, nowMs, row.task_id)
    }

    const updatedDraft = deps.db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(row.id)
    const updatedTask = row.task_id ? deps.db.prepare('SELECT * FROM tasks WHERE id = ?').get(row.task_id) : null

    deps.broadcast('draft_published', { draft: updatedDraft, result })
    if (updatedTask) deps.broadcast('task_update', { task: updatedTask })

    try { deps.onSheetsLog({ ...draft, metadata: {} }, result) } catch { /* sheets not critical */ }
  }

  async function reject(draftId: string, reason: string): Promise<void> {
    const nowMs = Date.now()
    const result = deps.db.prepare(`
      UPDATE connector_drafts
      SET status = 'rejected', rejection_reason = ?, updated_at = ?
      WHERE id = ? AND status = 'pending_approval'
    `).run(reason, nowMs, draftId)
    if ((result as { changes: number }).changes === 0) return // already actioned
    deps.broadcast('draft_rejected', { draftId, reason })
  }

  async function processPublishQueue(): Promise<void> {
    const due = deps.db.prepare(`
      SELECT q.id as queue_id, q.draft_id, d.*
      FROM connector_publish_queue q
      JOIN connector_drafts d ON d.id = q.draft_id
      WHERE q.scheduled_after <= ?
    `).all(Date.now()) as unknown as Array<StoredDraftRow & { queue_id: number }>

    for (const item of due) {
      await publish(item)
      deps.db.prepare('DELETE FROM connector_publish_queue WHERE id = ?').run(item.queue_id)
    }
  }

  return { createDraft, approve, reject, processPublishQueue }
}
