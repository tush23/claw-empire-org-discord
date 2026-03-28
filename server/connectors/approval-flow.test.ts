// server/connectors/approval-flow.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { createApprovalFlow } from './approval-flow.js'
import type { ConnectorPlatform } from './types.js'

function makeTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE tasks (
      id TEXT PRIMARY KEY, title TEXT, description TEXT, status TEXT DEFAULT 'inbox',
      result TEXT, completed_at INTEGER,
      created_at INTEGER DEFAULT (unixepoch()*1000), updated_at INTEGER DEFAULT (unixepoch()*1000)
    );
    CREATE TABLE connector_drafts (
      id TEXT PRIMARY KEY, task_id TEXT, agent_id TEXT, platform TEXT NOT NULL,
      content TEXT NOT NULL, media_urls_json TEXT DEFAULT '[]', reply_to_id TEXT,
      scheduled_at INTEGER, status TEXT NOT NULL DEFAULT 'pending_approval',
      discord_message_id TEXT, discord_channel_id TEXT, platform_post_id TEXT, platform_post_url TEXT,
      published_at INTEGER, rejection_reason TEXT,
      created_at INTEGER DEFAULT (unixepoch()*1000), updated_at INTEGER DEFAULT (unixepoch()*1000)
    );
    CREATE TABLE connector_publish_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT, draft_id TEXT NOT NULL,
      platform TEXT NOT NULL, scheduled_after INTEGER NOT NULL,
      created_at INTEGER DEFAULT (unixepoch()*1000)
    );
    INSERT INTO tasks (id, title, description, status) VALUES ('task_1', 'Test task', 'desc', 'in_progress');
  `)
  return db
}

describe('ApprovalFlow', () => {
  let db: DatabaseSync
  let broadcast: any
  let mockPublish: any
  let mockDiscordNotify: any
  let flow: any

  beforeEach(() => {
    db = makeTestDb()
    broadcast = vi.fn()
    mockPublish = vi.fn().mockResolvedValue({
      platformPostId: 'post_123',
      platformPostUrl: 'https://twitter.com/i/tweet/post_123',
      publishedAt: new Date(),
      metadata: {},
    })
    mockDiscordNotify = vi.fn().mockResolvedValue('discord_msg_001')
    flow = createApprovalFlow({
      db,
      broadcast,
      sendDiscordApprovalNotification: mockDiscordNotify,
      publishViaConnector: mockPublish,
      onSheetsLog: vi.fn(),
    })
  })

  it('createDraft inserts DB row with pending_approval status', async () => {
    const draft = await flow.createDraft({
      platform: 'x' as ConnectorPlatform,
      content: 'Test tweet',
      taskId: 'task_1',
      agentId: 'agent_1',
      metadata: {},
    })

    const row = db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(draft.id) as any
    expect(row).toBeDefined()
    expect(row.status).toBe('pending_approval')
    expect(row.content).toBe('Test tweet')
  })

  it('createDraft broadcasts draft_created and sends Discord notification', async () => {
    await flow.createDraft({ platform: 'x', content: 'Hi', taskId: 'task_1', agentId: 'a1', metadata: {} })
    expect(broadcast).toHaveBeenCalledWith('draft_created', expect.any(Object))
    expect(mockDiscordNotify).toHaveBeenCalledOnce()
  })

  it('approve triggers publish and marks draft published', async () => {
    const draft = await flow.createDraft({ platform: 'x', content: 'Hi', taskId: 'task_1', agentId: 'a1', metadata: {} })
    await flow.approve(draft.id)

    const row = db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(draft.id) as any
    expect(row.status).toBe('published')
    expect(row.platform_post_id).toBe('post_123')
    expect(mockPublish).toHaveBeenCalledOnce()
  })

  it('concurrent approvals: second approve is a no-op', async () => {
    const draft = await flow.createDraft({ platform: 'x', content: 'Hi', taskId: 'task_1', agentId: 'a1', metadata: {} })
    await Promise.all([flow.approve(draft.id), flow.approve(draft.id)])
    expect(mockPublish).toHaveBeenCalledTimes(1) // publish called only once
  })

  it('reject sets status to rejected with reason', async () => {
    const draft = await flow.createDraft({ platform: 'x', content: 'Hi', taskId: 'task_1', agentId: 'a1', metadata: {} })
    await flow.reject(draft.id, 'Off-brand')

    const row = db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(draft.id) as any
    expect(row.status).toBe('rejected')
    expect(row.rejection_reason).toBe('Off-brand')
    expect(broadcast).toHaveBeenCalledWith('draft_rejected', expect.objectContaining({ draftId: draft.id }))
  })

  it('broadcasts draft_failed when publish throws', async () => {
    vi.useFakeTimers()
    mockPublish.mockRejectedValue(Object.assign(new Error('API error'), { statusCode: 500 }))
    const draft = await flow.createDraft({ platform: 'x', content: 'Hi', taskId: 'task_1', agentId: 'a1', metadata: {} })
    
    const approvePromise = flow.approve(draft.id)
    
    // Advance timers for all retries
    for (let i = 0; i < 3; i++) {
      await vi.advanceTimersByTimeAsync(10000)
    }
    
    await approvePromise

    const row = db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(draft.id) as any
    expect(row.status).toBe('failed')
    expect(broadcast).toHaveBeenCalledWith('draft_failed', expect.objectContaining({ draftId: draft.id }))
    vi.useRealTimers()
  })
})
