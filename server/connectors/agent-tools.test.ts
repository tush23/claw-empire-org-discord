// server/connectors/agent-tools.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { buildConnectorTools } from './agent-tools.js'
import { connectorRegistry } from './registry.js'

function makeTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE connector_drafts (
      id TEXT PRIMARY KEY, task_id TEXT, agent_id TEXT, platform TEXT NOT NULL,
      content TEXT NOT NULL, media_urls_json TEXT DEFAULT '[]', reply_to_id TEXT,
      scheduled_at INTEGER, status TEXT NOT NULL DEFAULT 'pending_approval',
      discord_message_id TEXT, discord_channel_id TEXT, platform_post_id TEXT, platform_post_url TEXT,
      published_at INTEGER, rejection_reason TEXT,
      created_at INTEGER DEFAULT (unixepoch()*1000), updated_at INTEGER DEFAULT (unixepoch()*1000)
    );
  `)
  return db
}

describe('Agent Tools', () => {
  let db: DatabaseSync
  let broadcast: any
  let mockDiscordNotify: any
  let tools: any

  beforeEach(() => {
    db = makeTestDb()
    broadcast = vi.fn()
    mockDiscordNotify = vi.fn().mockResolvedValue('msg_123')
    tools = buildConnectorTools('agent_1', {
      db,
      broadcast,
      sendDiscordApprovalNotification: mockDiscordNotify,
      publishViaConnector: vi.fn(),
      onSheetsLog: vi.fn(),
    })
  })

  it('create_draft inserts row and sends Discord notification', async () => {
    const res = await tools.create_draft({
      platform: 'x',
      content: 'Automated tweet',
      taskId: 'task_1'
    })

    expect(res.status).toBe('pending_approval')
    const row = db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(res.draftId) as any
    expect(row).toBeDefined()
    expect(row.agent_id).toBe('agent_1')
    expect(mockDiscordNotify).toHaveBeenCalledOnce()
  })

  it('read_sheet throws if google-sheets not connected', async () => {
    vi.spyOn(connectorRegistry, 'isConnected').mockReturnValue(false)
    await expect(tools.read_sheet({ tabName: 'Config' })).rejects.toThrow('Google Sheets not connected')
  })
})
