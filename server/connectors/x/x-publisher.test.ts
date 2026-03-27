// server/connectors/x/x-publisher.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { XPublisher } from './x-publisher.js'
import type { ContentDraft } from '../types.js'

const mockFetch = vi.fn()

const baseDraft: ContentDraft = {
  id: 'draft_1',
  platform: 'x',
  agentId: 'agent_1',
  taskId: 'task_1',
  content: 'Hello LawUnbox community! #legaltech',
  metadata: {},
}

describe('XPublisher', () => {
  let publisher: XPublisher

  beforeEach(() => {
    publisher = new XPublisher({ fetchImpl: mockFetch })
    publisher.setAccessToken('test-access-token')
    vi.clearAllMocks()
  })

  it('posts a tweet and returns PublishResult', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ data: { id: '1234567890', text: baseDraft.content } }),
    })

    const result = await publisher.publish(baseDraft)

    expect(mockFetch).toHaveBeenCalledOnce()
    const [url, options] = mockFetch.mock.calls[0] as [string, any]
    expect(url).toBe('https://api.twitter.com/2/tweets')
    expect(options.method).toBe('POST')
    expect(JSON.parse(options.body as string)).toMatchObject({ text: baseDraft.content })
    expect(result.platformPostId).toBe('1234567890')
    expect(result.platformPostUrl).toContain('1234567890')
  })

  it('posts a reply with in_reply_to_tweet_id when replyTo is set', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ data: { id: '9999', text: 'reply' } }),
    })

    const replyDraft: ContentDraft = { ...baseDraft, replyTo: 'tweet_parent_123' }
    await publisher.publish(replyDraft)

    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string) as { reply?: { in_reply_to_tweet_id: string } }
    expect(body.reply?.in_reply_to_tweet_id).toBe('tweet_parent_123')
  })

  it('throws ApiError with statusCode on 403', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 403,
      text: async () => 'forbidden',
    })

    await expect(publisher.publish(baseDraft)).rejects.toMatchObject({ statusCode: 403 })
  })

  it('throws ApiError with statusCode on 429', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 429,
      headers: new Headers({ 'retry-after': '60' }),
      text: async () => 'rate limited',
    })

    await expect(publisher.publish(baseDraft)).rejects.toMatchObject({ statusCode: 429, retryAfter: 60 })
  })
})
