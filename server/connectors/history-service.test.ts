// server/connectors/history-service.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { RecentHistoryService, ContextSlicer } from './history-service.js'

function makeTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE connector_drafts (
      id TEXT PRIMARY KEY, platform TEXT NOT NULL, content TEXT NOT NULL, status TEXT, published_at INTEGER, rejection_reason TEXT, updated_at INTEGER
    );
  `)
  return db
}

describe('RecentHistoryService', () => {
  let db: DatabaseSync
  let service: RecentHistoryService

  beforeEach(() => {
    db = makeTestDb()
    service = new RecentHistoryService(db)
  })

  it('fetches last 5 published drafts from DB', async () => {
    for (let i = 1; i <= 7; i++) {
      db.prepare("INSERT INTO connector_drafts (id, platform, content, status, published_at, updated_at) VALUES (?, 'x', ?, 'published', ?, ?)")
        .run(`d${i}`, `Content ${i}`, Date.now() + i, Date.now() + i)
    }

    const history = await service.getLocalHistory()
    expect(history).toHaveLength(5)
    expect(history[0].content).toBe('Content 7') // most recent first
  })
})

describe('ContextSlicer', () => {
  it('formats history into a compact string', () => {
    const history = [
      { platform: 'x', content: 'Post 1', publishedAt: '2026-03-27' },
      { platform: 'reddit', content: 'Post 2', publishedAt: '2026-03-26' }
    ]
    const result = ContextSlicer.format(history)
    expect(result).toContain('RECENT SOCIAL MEDIA CONTEXT')
    expect(result).toContain('[X] (2026-03-27): Post 1')
    expect(result).toContain('[REDDIT] (2026-03-26): Post 2')
  })
})
