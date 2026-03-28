// server/connectors/linkedin/linkedin-publisher.ts
import type { ContentDraft, PublishResult } from '../types.js'

export class LinkedInPublisher {
  private accessToken: string | null = null
  private personId: string | null = null // LinkedIn URN: urn:li:person:ID
  private baseUrl = "https://api.linkedin.com/v2"

  constructor(private fetchImpl: typeof fetch = fetch) {}

  setCredentials(token: string, personId: string): void {
    this.accessToken = token
    this.personId = personId
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    if (!this.accessToken) throw new Error('LinkedInPublisher: no access token')
    
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      ...options,
      headers: {
        'Authorization': `Bearer ${this.accessToken}`,
        'Content-Type': 'application/json',
        'X-Restli-Protocol-Version': '2.0.0',
        ...options.headers,
      },
    })

    if (!response.ok) {
      const text = await response.text()
      throw new Error(`LinkedIn API error (${response.status}): ${text}`)
    }

    if (response.status === 201 || response.status === 204) return {} as T
    return response.json() as Promise<T>
  }

  async publish(draft: ContentDraft): Promise<PublishResult> {
    if (!this.personId) throw new Error('LinkedInPublisher: no person ID')

    const author = this.personId.startsWith('urn:li:') ? this.personId : `urn:li:person:${this.personId}`

    const body = {
      author,
      lifecycleState: 'PUBLISHED',
      specificContent: {
        'com.linkedin.ugc.ShareContent': {
          shareCommentary: {
            text: draft.content,
          },
          shareMediaCategory: 'NONE',
        },
      },
      visibility: {
        'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC',
      },
    }

    const res = await this.request<any>('/ugcPosts', {
      method: 'POST',
      body: JSON.stringify(body),
    })

    // LinkedIn returns 201 Created with an ID in the X-RestLi-Id header or body
    const id = res.id || 'urn:li:share:unknown'

    return {
      platformPostId: id,
      platformPostUrl: `https://www.linkedin.com/feed/update/${id}/`,
      publishedAt: new Date(),
      metadata: { authorUrn: author },
    }
  }

  async getMetrics(postId: string): Promise<import('../types.js').MetricSnapshot> {
    // LinkedIn socialMetadata API
    const res = await this.request<any>(`/socialActions/${postId}`)
    return {
      likes: res.likesSummary?.totalLikes || 0,
      shares: 0, 
      comments: res.commentsSummary?.totalComments || 0,
    }
  }
}
