// server/connectors/reddit/reddit-connector.ts
import type { DatabaseSync } from 'node:sqlite'
import type {
  IConnector, ConnectorPlatform, ConnectorCapability,
  ConnectorCredentials, ConnectorHealth,
  ContentDraft, PublishResult,
  ListenConfig, InboundEvent,
} from '../types.js'
import { RedditPublisher } from './reddit-publisher.js'
import { RedditListener } from './reddit-listener.js'

export class RedditConnector implements IConnector {
  readonly platform: ConnectorPlatform = 'reddit'
  readonly capabilities: ConnectorCapability[] = ['publish', 'listen_dm', 'listen_mention', 'listen_keyword', 'metrics' as any]

  private publisher: RedditPublisher | null = null
  private listener: RedditListener | null = null
  private db: DatabaseSync | null = null
  private connected = false
  private accountHandle = ''
  private credentials: ConnectorCredentials | null = null

  constructor(opts?: { db?: DatabaseSync }) {
    this.db = opts?.db ?? null
  }

  async connect(credentials: ConnectorCredentials): Promise<void> {
    this.credentials = credentials
    this.accountHandle = credentials.accountHandle

    // Check token expiry
    if (credentials.expiresAt && credentials.expiresAt.getTime() - Date.now() < 5 * 60 * 1000) {
        throw Object.assign(new Error('Reddit token expired or expiring'), { statusCode: 401 })
    }

    this.publisher = new RedditPublisher()
    this.publisher.setAccessToken(credentials.accessToken)

    if (this.db) {
      this.listener = new RedditListener({ db: this.db })
      this.listener.setAccessToken(credentials.accessToken)
    }

    this.connected = true
  }

  async disconnect(): Promise<void> {
    await this.listener?.stop()
    this.publisher = null
    this.listener = null
    this.connected = false
    this.credentials = null
  }

  async healthCheck(): Promise<ConnectorHealth> {
    if (!this.connected || !this.credentials) {
      return { status: 'error', errorMessage: 'not connected', lastCheckedAt: new Date() }
    }
    try {
      const res = await fetch('https://oauth.reddit.com/api/v1/me', {
        headers: {
          Authorization: `Bearer ${this.credentials.accessToken}`,
          'User-Agent': 'Claw-Empire/1.0',
        },
      })
      if (res.status === 401) return { status: 'auth_expired', accountHandle: this.credentials.accountHandle, lastCheckedAt: new Date() }
      if (!res.ok) return { status: 'error', lastCheckedAt: new Date() }
      return { status: 'healthy', accountHandle: this.credentials.accountHandle, lastCheckedAt: new Date() }
    } catch {
      return { status: 'error', lastCheckedAt: new Date() }
    }
  }

  async publish(draft: ContentDraft): Promise<PublishResult> {
    if (!this.publisher) throw new Error('RedditConnector: not connected')
    return this.publisher.publish(draft)
  }

  async getMetrics(platformPostId: string): Promise<import('../types.js').MetricSnapshot> {
    if (!this.credentials) throw new Error('RedditConnector: not connected')
    // Reddit ID format: t3_id
    const id = platformPostId.startsWith('t3_') ? platformPostId : `t3_${platformPostId}`
    const res = await fetch(`https://oauth.reddit.com/api/info?id=${id}`, {
      headers: {
        Authorization: `Bearer ${this.credentials.accessToken}`,
        'User-Agent': 'Claw-Empire/1.0',
      },
    })
    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Reddit metrics fetch failed: ${text}`)
    }
    const json = await res.json() as { data: { children: Array<{ data: { score: number; num_comments: number } }> } }
    const post = json.data.children[0]?.data
    if (!post) throw new Error(`Reddit post not found: ${platformPostId}`)
    return {
      likes: post.score,
      shares: 0, // Reddit doesn't easily expose "shares" via info API
      comments: post.num_comments,
    }
  }

  async startListening(config: ListenConfig): Promise<void> {
    if (!this.listener) throw new Error('RedditConnector: no listener (db required)')
    await this.listener.start(config)
  }

  async stopListening(): Promise<void> {
    await this.listener?.stop()
  }

  onEvent(handler: (event: InboundEvent) => void): void {
    this.listener?.onEvent(handler)
  }
}
