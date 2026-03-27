// server/connectors/google-sheets/sheets-writer.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('googleapis', () => {
  const mockAppend = vi.fn().mockResolvedValue({ data: { updates: { updatedRange: 'X Posts!A2:J2', updatedRows: 1 } } })
  const mockUpdate = vi.fn().mockResolvedValue({ data: {} })
  return {
    google: {
      sheets: vi.fn(() => ({
        spreadsheets: { values: { append: mockAppend, update: mockUpdate } },
      })),
      auth: { GoogleAuth: vi.fn(), OAuth2: vi.fn() },
    },
  }
})

import { google } from 'googleapis'
import { SheetsWriter } from './sheets-writer.js'
import type { ContentDraft, PublishResult, InboundEvent } from '../types.js'

describe('SheetsWriter', () => {
  let writer: SheetsWriter
  const fakeAuth = {}

  beforeEach(() => {
    vi.useFakeTimers()
    writer = new SheetsWriter('spreadsheet-id-123')
    writer.setAuth(fakeAuth as Parameters<typeof SheetsWriter.prototype.setAuth>[0])
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it('logPublishedPost queues write and flushes after 5s', async () => {
    const draft: ContentDraft = {
      id: 'draft_1', platform: 'x', agentId: 'agent_1', taskId: 'task_1',
      content: 'Hello world', metadata: {},
    }
    const result: PublishResult = {
      platformPostId: 'tweet_123', platformPostUrl: 'https://x.com/i/tweet/123',
      publishedAt: new Date(), metadata: {},
    }
    const mockAppend = vi.mocked(google.sheets({} as Parameters<typeof google.sheets>[0]).spreadsheets.values.append)

    writer.logPublishedPost(draft, result)

    // Before flush — append not yet called
    expect(mockAppend).not.toHaveBeenCalled()

    // Advance time by 5.1s to trigger flush
    await vi.advanceTimersByTimeAsync(5100)
    expect(mockAppend).toHaveBeenCalledOnce()
  })

  it('logInboundEvent queues write to Inbound Events tab', async () => {
    const event: InboundEvent = {
      id: 'evt_1', platform: 'x', type: 'dm', author: 'user1',
      content: 'Hello', metadata: {}, receivedAt: new Date(),
    }
    const mockAppend = vi.mocked(google.sheets({} as Parameters<typeof google.sheets>[0]).spreadsheets.values.append)

    writer.logInboundEvent(event, 'task_42')
    await vi.advanceTimersByTimeAsync(5100)

    expect(mockAppend).toHaveBeenCalledOnce()
    const callArgs = mockAppend.mock.calls[0][0] as { range: string; requestBody: { values: string[][] } }
    expect(callArgs.range).toContain('Inbound Events')
    expect(callArgs.requestBody.values[0]).toContain('task_42')
  })

  it('batches multiple writes to same tab into one API call', async () => {
    const event: InboundEvent = {
      id: 'evt_1', platform: 'x', type: 'dm', author: 'user1',
      content: 'Hello', metadata: {}, receivedAt: new Date(),
    }
    const mockAppend = vi.mocked(google.sheets({} as Parameters<typeof google.sheets>[0]).spreadsheets.values.append)

    writer.logInboundEvent(event, 'task_1')
    writer.logInboundEvent({ ...event, id: 'evt_2' }, 'task_2')
    await vi.advanceTimersByTimeAsync(5100)

    // Two rows to same tab → one API call with 2 rows
    expect(mockAppend).toHaveBeenCalledOnce()
    const callArgs = mockAppend.mock.calls[0][0] as { requestBody: { values: string[][] } }
    expect(callArgs.requestBody.values).toHaveLength(2)
  })
})
