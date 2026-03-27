// server/connectors/inbound-router.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { createInboundRouter } from './inbound-router.js'
import type { InboundEvent } from './types.js'

function makeTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE departments (id TEXT PRIMARY KEY, name TEXT, slug TEXT);
    CREATE TABLE agents (id TEXT PRIMARY KEY, name TEXT, department_id TEXT);
    CREATE TABLE tasks (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT,
      department_id TEXT, assigned_agent_id TEXT, status TEXT DEFAULT 'inbox',
      task_type TEXT DEFAULT 'general', workflow_pack_key TEXT DEFAULT 'development',
      source TEXT, source_platform TEXT, source_event_id TEXT, source_url TEXT,
      project_path TEXT DEFAULT '',
      created_at INTEGER DEFAULT (unixepoch()*1000), updated_at INTEGER DEFAULT (unixepoch()*1000)
    );
    CREATE TABLE connector_inbound_events (
      id TEXT NOT NULL, platform TEXT NOT NULL, type TEXT NOT NULL,
      author TEXT NOT NULL, content TEXT NOT NULL, url TEXT,
      task_id TEXT, metadata_json TEXT,
      received_at INTEGER DEFAULT (unixepoch()*1000),
      PRIMARY KEY (platform, id)
    );
    INSERT INTO departments VALUES ('mkt', 'Marketing & Growth', 'marketing');
    INSERT INTO agents (id, name, department_id) VALUES ('buzz_1', 'Buzz', 'mkt');
    INSERT INTO agents (id, name, department_id) VALUES ('scout_1', 'Scout', 'mkt');
  `)
  return db
}

describe('InboundRouter', () => {
  let db: DatabaseSync
  let broadcast: any
  let router: any

  beforeEach(() => {
    db = makeTestDb()
    broadcast = vi.fn()
    router = createInboundRouter({
      db,
      broadcast,
      getMarketingDeptId: () => 'mkt',
      getScoutAgentId: () => 'scout_1',
      getBuzzAgentId: () => 'buzz_1',
      onSheetsLog: vi.fn().mockResolvedValue(undefined),
    })
  })

  const baseEvent: InboundEvent = {
    id: 'evt_001', platform: 'x', type: 'dm',
    author: 'testuser', content: 'Hello LawUnbox',
    metadata: {}, receivedAt: new Date(),
  }

  it('creates a task in the DB for a new event', async () => {
    await router.route(baseEvent)

    const task = db.prepare('SELECT * FROM tasks WHERE source_event_id = ?').get('evt_001') as any
    expect(task).toBeDefined()
    expect(task.title).toContain('[X]')
    expect(task.source).toBe('connector')
    expect(task.source_platform).toBe('x')
  })

  it('persists the event in connector_inbound_events', async () => {
    await router.route(baseEvent)
    const evt = db.prepare('SELECT * FROM connector_inbound_events WHERE id = ? AND platform = ?').get('evt_001', 'x')
    expect(evt).toBeDefined()
  })

  it('deduplicates: same event ID routed twice creates only one task', async () => {
    await router.route(baseEvent)
    await router.route(baseEvent)

    const tasks = db.prepare('SELECT * FROM tasks WHERE source_event_id = ?').all('evt_001')
    expect(tasks).toHaveLength(1)
  })

  it('assigns DM to Scout agent', async () => {
    await router.route({ ...baseEvent, type: 'dm' })
    const task = db.prepare('SELECT * FROM tasks WHERE source_event_id = ?').get('evt_001') as any
    expect(task.assigned_agent_id).toBe('scout_1')
  })

  it('broadcasts task_update and connector_event', async () => {
    await router.route(baseEvent)
    expect(broadcast).toHaveBeenCalledWith('task_update', expect.any(Object))
    expect(broadcast).toHaveBeenCalledWith('connector_event', expect.objectContaining({ event: baseEvent }))
  })
})
