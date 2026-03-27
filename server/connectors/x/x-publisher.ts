// server/connectors/x/x-publisher.ts
import type { ContentDraft, PublishResult } from '../types.js'

const X_API_BASE = 'https://api.twitter.com/2'

export class XPublisher {
  private accessToken: string | null = null
  private fetchImpl: typeof fetch

  constructor(opts?: { fetchImpl?: typeof fetch }) {
    this.fetchImpl = opts?.fetchImpl ?? fetch
  }

  setAccessToken(token: string): void {
    this.accessToken = token
  }

  async publish(draft: ContentDraft): Promise<PublishResult> {
    if (!this.accessToken) throw new Error('XPublisher: no access token')

    const body: Record<string, unknown> = { text: draft.content }
    if (draft.replyTo) {
      body.reply = { in_reply_to_tweet_id: draft.replyTo }
    }

    const res = await this.fetchImpl(`${X_API_BASE}/tweets`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })

    if (!res.ok) {
      const retryAfter = res.headers?.get('retry-after')
      const text = await res.text()
      throw Object.assign(new Error(`X publish failed (${res.status}): ${text}`), {
        statusCode: res.status,
        retryAfter: retryAfter ? Number(retryAfter) : undefined,
      })
    }

    const data = await res.json() as { data: { id: string; text: string } }
    const id = data.data.id
    return {
      platformPostId: id,
      platformPostUrl: `https://twitter.com/i/web/status/${id}`,
      publishedAt: new Date(),
      metadata: { text: data.data.text },
    }
  }
}
