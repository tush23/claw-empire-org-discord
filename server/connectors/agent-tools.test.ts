// server/connectors/agent-tools.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { buildConnectorTools } from './agent-tools.js'
import { connectorRegistry } from './registry.js'
import { applyMarketingSchema } from '../modules/bootstrap/schema/marketing-schema.ts'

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
  applyMarketingSchema(db)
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
      readSettingString: (key, fallback) => {
        if (key === 'marketing_storage_mode') return 'local'
        return fallback
      }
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

  it('read_sheet redirects to local repository when in local mode', async () => {
    // Insert a local calendar entry
    db.prepare(`
      INSERT INTO marketing_calendar (id, date, platform, brief, status)
      VALUES ('550e8400-e29b-41d4-a716-446655440000', '2026-03-28', 'x', 'Local Post', 'pending')
    `).run()

    const res = await tools.read_sheet({ tabName: 'Content Calendar' })
    expect(res.totalRows).toBe(1)
    expect(res.rows[0][2]).toBe('Local Post')
  })

  it('write_sheet redirects to local repository when in local mode', async () => {
    await tools.write_sheet({
      tabName: 'Leads & Outreach',
      rows: [['2026-03-28', 'reddit', '@user', 'Interseted!', '90', 'new']]
    })

    const row = db.prepare('SELECT * FROM marketing_leads_crm WHERE handle = ?').get('@user') as any
    expect(row).toBeDefined()
    expect(row.score).toBe(90)
  })
})
