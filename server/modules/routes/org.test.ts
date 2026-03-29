// server/modules/routes/org.test.ts
import { describe, it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import express from 'express'
import request from 'supertest'
import { registerOrgRoutes } from './org.ts'

function makeTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (id TEXT PRIMARY KEY, slug TEXT, name TEXT, name_ko TEXT DEFAULT '', name_ja TEXT DEFAULT '', name_zh TEXT DEFAULT '', icon TEXT, color TEXT, description TEXT DEFAULT '', prompt TEXT DEFAULT '', sort_order INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS agents (id TEXT PRIMARY KEY, name TEXT, name_ko TEXT DEFAULT '', role TEXT, status TEXT DEFAULT 'idle', department_id TEXT, acts_as_planning_leader INTEGER DEFAULT 0, cli_provider TEXT DEFAULT 'claude', avatar_emoji TEXT DEFAULT '🤖');
    CREATE TABLE IF NOT EXISTS agent_skills (id TEXT PRIMARY KEY, agent_id TEXT, skill_id TEXT, skill_label TEXT, skill_repo TEXT NOT NULL, proficiency_level INTEGER DEFAULT 3);
    CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT, project_path TEXT NOT NULL DEFAULT '', core_goal TEXT DEFAULT '', status TEXT DEFAULT 'active');
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, title TEXT, status TEXT, department_id TEXT, assigned_agent_id TEXT, created_at INTEGER, updated_at INTEGER);
  `)
  db.prepare("INSERT INTO departments VALUES ('d1','dev','Dev','개발','開発','开发','💻','#3b82f6','','',1)").run()
  db.prepare("INSERT INTO agents VALUES ('a1','Ada','Ada','senior','idle','d1',0,'claude','💡')").run()
  db.prepare("INSERT INTO tasks VALUES ('t1','Fix bug','in_progress','d1','a1',0,0)").run()
  return db
}

describe('GET /api/org/topology', () => {
  it('returns departments with agents and task counts', async () => {
    const db = makeTestDb()
    const app = express()
    registerOrgRoutes({ app, db } as any)
    const res = await request(app).get('/api/org/topology')
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body.departments)).toBe(true)
    expect(res.body.departments[0].slug).toBe('dev')
    expect(res.body.departments[0].agents).toHaveLength(1)
    expect(res.body.departments[0].activeTasks).toBeGreaterThanOrEqual(0)
  })
})

describe('GET /api/org/department/:slug', () => {
  it('returns dept detail with agents and recent tasks', async () => {
    const db = makeTestDb()
    const app = express()
    registerOrgRoutes({ app, db } as any)
    const res = await request(app).get('/api/org/department/dev')
    expect(res.status).toBe(200)
    expect(res.body.slug).toBe('dev')
    expect(Array.isArray(res.body.agents)).toBe(true)
    expect(Array.isArray(res.body.recentTasks)).toBe(true)
  })
})

describe('GET /api/org/how-it-works', () => {
  it('returns the org flow explanation', async () => {
    const db = makeTestDb()
    const app = express()
    registerOrgRoutes({ app, db } as any)
    const res = await request(app).get('/api/org/how-it-works')
    expect(res.status).toBe(200)
    expect(res.body).toHaveProperty('taskFlow')
    expect(res.body).toHaveProperty('departments')
    expect(res.body).toHaveProperty('connectors')
  })
})

describe('GET /api/org/status', () => {
  it('returns connected=false when org_root not set', async () => {
    const db = makeTestDb()
    const app = express()
    registerOrgRoutes({ app, db, broadcast: () => {} } as any)
    const res = await request(app).get('/api/org/status')
    expect(res.status).toBe(200)
    expect(res.body.connected).toBe(false)
  })

  it('returns connected=true when org_root is set', async () => {
    const db = makeTestDb()
    db.prepare("INSERT INTO settings (key, value) VALUES ('org_root', '/tmp/test-org')").run()
    db.prepare("INSERT INTO settings (key, value) VALUES ('org_name', 'Test Co')").run()
    const app = express()
    registerOrgRoutes({ app, db, broadcast: () => {} } as any)
    const res = await request(app).get('/api/org/status')
    expect(res.status).toBe(200)
    expect(res.body.connected).toBe(true)
    expect(res.body.orgName).toBe('Test Co')
  })
})

describe('POST /api/org/resync', () => {
  it('returns 400 when no org_root set', async () => {
    const db = makeTestDb()
    const app = express()
    app.use(express.json())
    registerOrgRoutes({ app, db, broadcast: () => {} } as any)
    const res = await request(app).post('/api/org/resync')
    expect(res.status).toBe(400)
  })
})
