// server/modules/routes/org.test.ts
import { describe, it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import express from 'express'
import request from 'supertest'
import { registerOrgRoutes } from './org.ts'

function makeTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (id TEXT PRIMARY KEY, slug TEXT, name TEXT, icon TEXT, color TEXT, description TEXT, prompt TEXT, sort_order INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS agents (id TEXT PRIMARY KEY, name TEXT, role TEXT, status TEXT, department_id TEXT);
    CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, title TEXT, status TEXT, department_id TEXT, assigned_agent_id TEXT, created_at INTEGER, updated_at INTEGER);
  `)
  db.prepare("INSERT INTO departments VALUES ('d1','dev','Dev','💻','#3b82f6','Builds software','',1)").run()
  db.prepare("INSERT INTO agents VALUES ('a1','Ada','senior','idle','d1')").run()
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
