// server/connectors/detailed-scenarios.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { createApprovalFlow } from './approval-flow.js'
import { createCredentialStore } from './credential-store.js'
import { SheetsWriter } from './google-sheets/sheets-writer.js'
import { randomUUID } from 'node:crypto'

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
    CREATE TABLE connector_oauth_states (
      state TEXT PRIMARY KEY, platform TEXT NOT NULL, code_verifier TEXT, expires_at INTEGER
    );
  `)
  return db
}

describe('Detailed Scenarios & Edge Cases', () => {
  let db: DatabaseSync
  let broadcast: any
  let mockPublish: any
  let flow: any

  beforeEach(() => {
    db = makeTestDb()
    broadcast = vi.fn()
    mockPublish = vi.fn().mockResolvedValue({
      platformPostId: 'p123', platformPostUrl: 'url123', publishedAt: new Date(), metadata: {}
    })
    flow = createApprovalFlow({
      db,
      broadcast,
      sendDiscordApprovalNotification: vi.fn().mockResolvedValue('discord_123'),
      publishViaConnector: mockPublish,
      onSheetsLog: vi.fn(),
    })
  })

  describe('Concurrency & Atomicity', () => {
    it('prevents race conditions when UI and Discord approve simultaneously', async () => {
      const draft = await flow.createDraft({
        platform: 'x', content: 'Race test', taskId: 't1', agentId: 'a1', metadata: {}
      })

      // Simulate two simultaneous approve calls (e.g., UI and Discord reaction arriving at same time)
      // They both hit the database at nearly the same time.
      // The first one should succeed, the second one should do nothing.
      await Promise.all([
        flow.approve(draft.id),
        flow.approve(draft.id)
      ])

      // Verify publish was only called ONCE
      expect(mockPublish).toHaveBeenCalledTimes(1)
      
      const row = db.prepare('SELECT status FROM connector_drafts WHERE id = ?').get(draft.id) as { status: string }
      expect(row.status).toBe('published')
    })

    it('prevents rejection if already approved', async () => {
      const draft = await flow.createDraft({
        platform: 'x', content: 'Rejection race', taskId: 't1', agentId: 'a1', metadata: {}
      })

      await flow.approve(draft.id)
      await flow.reject(draft.id, 'Too late')

      const row = db.prepare('SELECT status, rejection_reason FROM connector_drafts WHERE id = ?').get(draft.id) as any
      expect(row.status).toBe('published')
      expect(row.rejection_reason).toBeNull() // Rejection should have failed/skipped
    })
  })

  describe('SheetsWriter Batching Resilience', () => {
    it('recovers and flushes remaining tabs if one tab flush fails', async () => {
      const writer = new SheetsWriter('spreadsheet_123')
      const mockAppend = vi.fn()
        .mockRejectedValueOnce(new Error('API Error on Tab A')) // Fail first call
        .mockResolvedValueOnce({ data: {} })                   // Succeed second call

      // Mock the internal google sheets client
      ;(writer as any).getSheets = () => ({
        spreadsheets: {
          values: {
            append: mockAppend
          }
        }
      })
      writer.setAuth({} as any)

      // Add data to two different tabs
      writer.appendRow('Tab A', ['row1'])
      writer.appendRow('Tab B', ['row2'])

      await writer.flushAll()

      expect(mockAppend).toHaveBeenCalledTimes(2)
      // Verify Tab A was attempted and failed (error logged internally)
      // Verify Tab B was attempted and succeeded (writeQueue for B should be gone)
      expect((writer as any).writeQueue.has('Tab A')).toBe(false) // It deletes before trying to be safe or on catch
      expect((writer as any).writeQueue.has('Tab B')).toBe(false)
    })
  })

  describe('Scheduled Publishing', () => {
    it('queues drafts for later if scheduledAt is in the future', async () => {
      const future = new Date(Date.now() + 10000)
      const draft = await flow.createDraft({
        platform: 'x', content: 'Future post', taskId: 't1', agentId: 'a1', metadata: {},
        scheduledAt: future
      })

      await flow.approve(draft.id)

      // Should NOT be published immediately
      expect(mockPublish).not.toHaveBeenCalled()
      
      const draftRow = db.prepare('SELECT status FROM connector_drafts WHERE id = ?').get(draft.id) as any
      expect(draftRow.status).toBe('approved') // Status is approved but not published yet

      const queueRow = db.prepare('SELECT * FROM connector_publish_queue WHERE draft_id = ?').get(draft.id)
      expect(queueRow).toBeDefined()
    })
  })
})
