// server/connectors/reddit/reddit-listener.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { RedditListener } from './reddit-listener.js'
import type { InboundEvent, ListenConfig } from '../types.js'

function makeTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE connector_listener_state (
      platform TEXT NOT NULL, event_type TEXT NOT NULL,
      last_seen_id TEXT, last_polled_at INTEGER,
      PRIMARY KEY (platform, event_type)
    );
    CREATE TABLE connector_inbound_events (
      id TEXT NOT NULL,
      platform TEXT NOT NULL,
      type TEXT NOT NULL,
      author TEXT NOT NULL,
      content TEXT NOT NULL,
      url TEXT,
      task_id INTEGER,
      metadata_json TEXT,
      received_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (platform, id)
    );
  `)
  return db
}

const defaultConfig: ListenConfig = {
  enableDMs: true, enableMentions: true, enableKeywords: true,
  keywords: ['lawunbox'], pollIntervalMs: 100,
  subreddits: ['legaltech']
}

describe('RedditListener', () => {
  let listener: RedditListener
  let mockFetch: any
  let capturedEvents: InboundEvent[]

  beforeEach(() => {
    vi.useFakeTimers()
    mockFetch = vi.fn()
    capturedEvents = []
    listener = new RedditListener({ fetchImpl: mockFetch, db: makeTestDb() })
    listener.setAccessToken('reddit-token')
    listener.onEvent(event => capturedEvents.push(event))
  })

  afterEach(async () => {
    await listener.stop()
    vi.useRealTimers()
  })

  it('emits InboundEvent for new DM', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          children: [{
            kind: 't4',
            data: {
              id: 'msg_001', name: 't4_msg_001',
              subject: 'Question', body: 'Hello Reddit',
              author: 'user_reddit', created_utc: Date.now() / 1000,
              subreddit: null
            }
          }]
        }
      }),
    })

    await listener.start({ ...defaultConfig, enableMentions: false, enableKeywords: false })
    await vi.advanceTimersByTimeAsync(150)

    expect(capturedEvents).toHaveLength(1)
    expect(capturedEvents[0].type).toBe('dm')
    expect(capturedEvents[0].author).toBe('user_reddit')
    expect(capturedEvents[0].content).toBe('Hello Reddit')
    expect(capturedEvents[0].id).toBe('t4_msg_001')
  })
})
