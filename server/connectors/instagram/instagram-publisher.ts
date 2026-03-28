// server/connectors/instagram/instagram-publisher.ts
import type { ContentDraft, PublishResult } from '../types.js'

export class InstagramPublisher {
  private accessToken: string | null = null
  private businessAccountId: string | null = null
  private baseUrl = "https://graph.facebook.com/v22.0"

  constructor(private fetchImpl: typeof fetch = fetch) {}

  setCredentials(token: string, accountId: string): void {
    this.accessToken = token
    this.businessAccountId = accountId
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    if (!this.accessToken) throw new Error('InstagramPublisher: no access token')
    const url = path.startsWith("http") ? path : `${this.baseUrl}${path}`
    const separator = url.includes("?") ? "&" : "?"
    const finalUrl = `${url}${separator}access_token=${this.accessToken}`

    const response = await this.fetchImpl(finalUrl, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    })

    if (!response.ok) {
      const errorData = (await response.json().catch(() => ({}))) as any
      const message = errorData.error?.message || "Unknown Instagram API error"
      throw new Error(`Instagram API error (${response.status}): ${message}`)
    }

    return response.json() as Promise<T>
  }

  async publish(draft: ContentDraft): Promise<PublishResult> {
    if (!this.businessAccountId) throw new Error('InstagramPublisher: no business account ID')
    
    // Task 7.2: Instagram REQUIRES an image URL. 
    // We check metadata or mediaUrls.
    const imageUrl = draft.mediaUrls?.[0] || (draft.metadata.imageUrl as string)
    if (!imageUrl) {
      throw new Error("Instagram requires a media URL (image/video). Please provide one in mediaUrls or metadata.")
    }

    // Step 1: Create media container
    const container = await this.request<{ id: string }>(`/${this.businessAccountId}/media`, {
      method: "POST",
      body: JSON.stringify({
        image_url: imageUrl,
        caption: draft.content,
      }),
    })

    // Step 2: Publish the container
    const result = await this.request<{ id: string }>(`/${this.businessAccountId}/media_publish`, {
      method: "POST",
      body: JSON.stringify({
        creation_id: container.id,
      }),
    })

    return {
      platformPostId: result.id,
      platformPostUrl: `https://www.instagram.com/reels/${result.id}/`, // Permalink is better but needs another fetch
      publishedAt: new Date(),
      metadata: { containerId: container.id },
    }
  }

  async getMetrics(postId: string): Promise<import('../types.js').MetricSnapshot> {
    // fields: impressions,reach,saved,engagement
    const res = await this.request<any>(`/${postId}/insights?metric=impressions,reach,saved,engagement`)
    const metrics: any = {}
    for (const item of res.data || []) {
      metrics[item.name] = item.values[0]?.value || 0
    }
    return {
      likes: metrics.engagement || 0,
      shares: metrics.saved || 0,
      comments: 0, // Needs separate media field fetch
      impressions: metrics.impressions || 0,
    }
  }
}
