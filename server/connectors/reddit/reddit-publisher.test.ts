// server/connectors/reddit/reddit-publisher.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { RedditPublisher } from './reddit-publisher.js'
import type { ContentDraft } from '../types.js'

const mockFetch = vi.fn()

const baseDraft: ContentDraft = {
  id: 'draft_1', platform: 'reddit', agentId: 'agent_1', taskId: 'task_1',
  content: 'This is a test post about legaltech.',
  metadata: { subreddit: 'legaltech', title: 'LawUnbox Update' },
}

describe('RedditPublisher', () => {
  let publisher: RedditPublisher

  beforeEach(() => {
    publisher = new RedditPublisher({ fetchImpl: mockFetch })
    publisher.setAccessToken('reddit-access-token')
    vi.clearAllMocks()
  })

  it('submits a post and returns PublishResult', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        json: {
          data: {
            url: 'https://www.reddit.com/r/legaltech/comments/test_id/',
            id: 'test_id',
            name: 't3_test_id'
          }
        }
      }),
    })

    const result = await publisher.publish(baseDraft)

    expect(mockFetch).toHaveBeenCalledOnce()
    const [url, options] = mockFetch.mock.calls[0] as [string, any]
    expect(url).toBe('https://oauth.reddit.com/api/submit')
    expect(options.method).toBe('POST')
    expect(result.platformPostId).toBe('t3_test_id')
    expect(result.platformPostUrl).toBe('https://www.reddit.com/r/legaltech/comments/test_id/')
  })

  it('throws ApiError on failure', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 403,
      text: async () => 'Forbidden',
    })

    await expect(publisher.publish(baseDraft)).rejects.toMatchObject({ statusCode: 403 })
  })
})
