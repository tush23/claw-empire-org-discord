// server/modules/routes/ops/settings-stats-velocity.test.ts
import { describe, it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import express from 'express'
import request from 'supertest'
import { registerOpsSettingsStatsRoutes } from './settings-stats.ts'

function makeTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY, title TEXT, department_id TEXT,
      status TEXT, assigned_agent_id TEXT, created_at INTEGER, updated_at INTEGER, completed_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS departments (id TEXT PRIMARY KEY, slug TEXT, name TEXT, icon TEXT, color TEXT);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
  `)
  db.prepare("INSERT INTO departments VALUES ('d1','dev','Dev','💻','#3b82f6')").run()
  db.prepare("INSERT INTO departments VALUES ('d2','qa','QA','🔍','#ef4444')").run()
  const now = Date.now()
  const fiveDaysAgo = now - 5 * 24 * 60 * 60 * 1000
  const fiveHoursAgo = now - 5 * 60 * 60 * 1000
  db.prepare("INSERT INTO tasks VALUES ('t1','T1','d1','done',NULL,?,?,?)").run(fiveDaysAgo, now, now)
  db.prepare("INSERT INTO tasks VALUES ('t2','T2','d1','done',NULL,?,?,?)").run(fiveDaysAgo, now, now)
  db.prepare("INSERT INTO tasks VALUES ('t3','T3','d2','done',NULL,?,?,?)").run(fiveDaysAgo, now, now)
  db.prepare("INSERT INTO tasks VALUES ('t4','Stuck','d1','in_progress',NULL,?,?,NULL)").run(fiveHoursAgo, fiveHoursAgo)
  return db
}

describe('GET /api/stats/velocity', () => {
  it('returns 7 days of completion data', async () => {
    const db = makeTestDb()
    const app = express()
    const ctx = { app, db, nowMs: () => Date.now(), broadcast: () => {} } as any
    registerOpsSettingsStatsRoutes(ctx)
    const res = await request(app).get('/api/stats/velocity')
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body.days)).toBe(true)
    expect(res.body.days.length).toBe(7)
    expect(res.body.days[0]).toHaveProperty('date')
    expect(res.body.days[0]).toHaveProperty('completed')
  })
})

describe('GET /api/stats/bottlenecks', () => {
  it('returns tasks stuck longer than threshold', async () => {
    const db = makeTestDb()
    const app = express()
    const ctx = { app, db, nowMs: () => Date.now(), broadcast: () => {} } as any
    registerOpsSettingsStatsRoutes(ctx)
    const res = await request(app).get('/api/stats/bottlenecks?stuckHours=4')
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body.bottlenecks)).toBe(true)
    expect(res.body.bottlenecks.length).toBeGreaterThanOrEqual(1)
    expect(res.body.bottlenecks[0].hours_stuck).toBeGreaterThan(4)
  })
})
