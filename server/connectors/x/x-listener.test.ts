// server/connectors/x/x-listener.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { XListener } from './x-listener.js'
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
}

describe('XListener', () => {
  let listener: XListener
  let mockFetch: any
  let capturedEvents: InboundEvent[]

  beforeEach(() => {
    vi.useFakeTimers()
    mockFetch = vi.fn()
    capturedEvents = []
    listener = new XListener({ fetchImpl: mockFetch, db: makeTestDb(), userId: 'my_user_id' })
    listener.setAccessToken('test-token')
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
        data: [{
          id: 'dm_001', text: 'Hello LawUnbox',
          sender_id: 'user_abc', created_at: new Date().toISOString(),
          dm_conversation_id: 'conv_1',
        }],
      }),
    })

    await listener.start({ ...defaultConfig, enableMentions: false, enableKeywords: false })
    await vi.advanceTimersByTimeAsync(150)

    expect(capturedEvents).toHaveLength(1)
    expect(capturedEvents[0].type).toBe('dm')
    expect(capturedEvents[0].author).toBe('user_abc')
    expect(capturedEvents[0].content).toBe('Hello LawUnbox')
    expect(capturedEvents[0].id).toBe('dm_001')
  })

  it('deduplicates: same event ID not emitted twice', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [{ id: 'dm_001', text: 'Hi', sender_id: 'userA', created_at: new Date().toISOString(), dm_conversation_id: 'c1' }],
      }),
    })

    await listener.start({ ...defaultConfig, enableMentions: false, enableKeywords: false })
    await vi.advanceTimersByTimeAsync(250) // two poll cycles

    expect(capturedEvents).toHaveLength(1) // only once despite two polls
  })

  it('stop() clears the interval', async () => {
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({ data: [] }) })
    await listener.start(defaultConfig)
    await listener.stop()
    const callCount = mockFetch.mock.calls.length
    await vi.advanceTimersByTimeAsync(500)
    expect(mockFetch.mock.calls.length).toBe(callCount) // no more calls after stop
  })

  it('respects enableDMs toggle', async () => {
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({ data: [] }) })
    await listener.start({ ...defaultConfig, enableDMs: false, enableMentions: false, enableKeywords: false })
    await vi.advanceTimersByTimeAsync(150)
    expect(mockFetch).not.toHaveBeenCalled()
  })
})
