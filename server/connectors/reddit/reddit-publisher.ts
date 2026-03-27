// server/connectors/reddit/reddit-publisher.ts
import type { ContentDraft, PublishResult } from '../types.js'

const REDDIT_OAUTH_BASE = 'https://oauth.reddit.com'

export class RedditPublisher {
  private accessToken: string | null = null
  private fetchImpl: typeof fetch

  constructor(opts?: { fetchImpl?: typeof fetch }) {
    this.fetchImpl = opts?.fetchImpl ?? fetch
  }

  setAccessToken(token: string): void {
    this.accessToken = token
  }

  async publish(draft: ContentDraft): Promise<PublishResult> {
    if (!this.accessToken) throw new Error('RedditPublisher: no access token')

    const subreddit = (draft.metadata.subreddit as string) || 'u_me'
    const title = (draft.metadata.title as string) || draft.content.slice(0, 50)

    const params = new URLSearchParams({
      sr: subreddit,
      kind: 'self',
      title: title,
      text: draft.content,
    })

    const res = await this.fetchImpl(`${REDDIT_OAUTH_BASE}/api/submit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Claw-Empire/1.0',
      },
      body: params.toString(),
    })

    if (!res.ok) {
      const text = await res.text()
      throw Object.assign(new Error(`Reddit publish failed (${res.status}): ${text}`), {
        statusCode: res.status,
      })
    }

    const data = await res.json() as { json: { data: { url: string; id: string; name: string } } }
    if (!data.json || !data.json.data) {
        throw new Error(`Reddit API returned unexpected format: ${JSON.stringify(data)}`)
    }

    return {
      platformPostId: data.json.data.name,
      platformPostUrl: data.json.data.url,
      publishedAt: new Date(),
      metadata: { redditId: data.json.data.id },
    }
  }
}
