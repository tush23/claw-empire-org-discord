// server/modules/routes/connectors.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import { DatabaseSync } from 'node:sqlite'
import { registerConnectorRoutes } from './connectors.js'
import { connectorRegistry } from '../../connectors/registry.js'

function makeTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE connector_drafts (
      id TEXT PRIMARY KEY, task_id TEXT, agent_id TEXT, platform TEXT NOT NULL,
      content TEXT NOT NULL, media_urls_json TEXT DEFAULT '[]', reply_to_id TEXT,
      scheduled_at INTEGER, status TEXT NOT NULL DEFAULT 'pending_approval',
      discord_message_id TEXT, platform_post_id TEXT, platform_post_url TEXT,
      published_at INTEGER, rejection_reason TEXT,
      created_at INTEGER DEFAULT (unixepoch()*1000), updated_at INTEGER DEFAULT (unixepoch()*1000)
    );
    CREATE TABLE connector_inbound_events (
      id TEXT NOT NULL, platform TEXT NOT NULL, type TEXT NOT NULL,
      author TEXT NOT NULL, content TEXT NOT NULL, url TEXT,
      task_id TEXT, metadata_json TEXT,
      received_at INTEGER DEFAULT (unixepoch()*1000),
      PRIMARY KEY (platform, id)
    );
    CREATE TABLE connector_oauth_states (
      state TEXT PRIMARY KEY, platform TEXT NOT NULL, code_verifier TEXT, expires_at INTEGER
    );
    CREATE TABLE connector_listen_config (
      platform TEXT PRIMARY KEY, enable_dms INTEGER, enable_mentions INTEGER, 
      enable_keywords INTEGER, keywords_json TEXT, subreddits_json TEXT, poll_interval_ms INTEGER
    );
  `)
  return db
}

describe('Connector Routes', () => {
  let app: express.Express
  let db: DatabaseSync
  let broadcast: any

  beforeEach(() => {
    app = express()
    app.use(express.json())
    db = makeTestDb()
    broadcast = vi.fn()
    registerConnectorRoutes(app, db, broadcast)
    vi.spyOn(connectorRegistry, 'isConnected').mockReturnValue(false)
  })

  it('GET /api/connectors returns platform status list', async () => {
    const res = await request(app).get('/api/connectors')
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body)).toBe(true)
    expect(res.body).toContainEqual(expect.objectContaining({ platform: 'x', status: 'disconnected' }))
  })

  it('GET /api/connectors/stats returns summary counts', async () => {
    const res = await request(app).get('/api/connectors/stats')
    expect(res.status).toBe(200)
    expect(res.body.drafts).toBeDefined()
    expect(res.body.events).toBeDefined()
  })

  it('POST /api/connectors/drafts creates a new pending draft', async () => {
    const res = await request(app).post('/api/connectors/drafts').send({
      platform: 'x',
      content: 'Hello World',
      taskId: 'task_123',
      agentId: 'agent_abc'
    })

    expect(res.status).toBe(201)
    expect(res.body.content).toBe('Hello World')
    expect(res.body.status).toBe('pending_approval')
    expect(broadcast).toHaveBeenCalledWith('draft_created', expect.any(Object))
  })

  it('GET /api/connectors/drafts filters by status', async () => {
    db.prepare("INSERT INTO connector_drafts (id, platform, content, status) VALUES ('d1', 'x', 'c1', 'published')").run()
    db.prepare("INSERT INTO connector_drafts (id, platform, content, status) VALUES ('d2', 'x', 'c2', 'pending_approval')").run()

    const res = await request(app).get('/api/connectors/drafts?status=published')
    expect(res.status).toBe(200)
    expect(res.body).toHaveLength(1)
    expect(res.body[0].id).toBe('d1')
  })
})
