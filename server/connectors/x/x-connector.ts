// server/connectors/x/x-connector.ts
import type { DatabaseSync } from 'node:sqlite'
import type {
  IConnector, ConnectorPlatform, ConnectorCapability,
  ConnectorCredentials, ConnectorHealth,
  ContentDraft, PublishResult,
  ListenConfig, InboundEvent,
} from '../types.js'
import { XPublisher } from './x-publisher.js'
import { XListener } from './x-listener.js'

export class XConnector implements IConnector {
  readonly platform: ConnectorPlatform = 'x'
  readonly capabilities: ConnectorCapability[] = ['publish', 'listen_dm', 'listen_mention', 'listen_keyword', 'metrics' as any]

  private publisher: XPublisher | null = null
  private listener: XListener | null = null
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

    // Check token expiry (within 5 min = needs refresh)
    if (credentials.expiresAt && credentials.expiresAt.getTime() - Date.now() < 5 * 60 * 1000) {
      throw Object.assign(new Error('X token expired or expiring'), { statusCode: 401 })
    }

    this.publisher = new XPublisher()
    this.publisher.setAccessToken(credentials.accessToken)

    if (this.db) {
      const userId = (credentials.extra as { userId?: string })?.userId ?? 'me'
      this.listener = new XListener({ db: this.db, userId })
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
      const res = await this.apiFetch('https://api.twitter.com/2/users/me')
      if (!res.ok) return { status: 'error', lastCheckedAt: new Date() }
      return { status: 'healthy', accountHandle: this.credentials.accountHandle, lastCheckedAt: new Date() }
    } catch (err: any) {
      if (err.statusCode === 401) return { status: 'auth_expired', accountHandle: this.credentials!.accountHandle, lastCheckedAt: new Date() }
      return { status: 'error', lastCheckedAt: new Date() }
    }
  }

  async publish(draft: ContentDraft): Promise<PublishResult> {
    if (!this.publisher || !this.credentials) throw new Error('XConnector: not connected')
    try {
      return await this.publisher.publish(draft)
    } catch (err: any) {
      if (err.statusCode === 401 && this.credentials.refreshToken) {
        await this.refresh()
        this.publisher.setAccessToken(this.credentials.accessToken)
        return await this.publisher.publish(draft)
      }
      throw err
    }
  }

  async getMetrics(platformPostId: string): Promise<import('../types.js').MetricSnapshot> {
    const res = await this.apiFetch(`https://api.twitter.com/2/tweets/${platformPostId}?tweet.fields=public_metrics`)
    if (!res.ok) {
      const text = await res.text()
      throw new Error(`X metrics fetch failed: ${text}`)
    }
    const json = await res.json() as { data: { public_metrics: { like_count: number; retweet_count: number; reply_count: number; impression_count?: number } } }
    const m = json.data.public_metrics
    return {
      likes: m.like_count,
      shares: m.retweet_count,
      comments: m.reply_count,
      impressions: m.impression_count,
    }
  }

  private async apiFetch(url: string, options: RequestInit = {}): Promise<Response> {
    if (!this.credentials) throw new Error('XConnector: not connected')
    
    const doFetch = () => fetch(url, {
      ...options,
      headers: {
        ...((options.headers as any) ?? {}),
        Authorization: `Bearer ${this.credentials!.accessToken}`,
      },
    })

    let res = await doFetch()
    if (res.status === 401 && this.credentials.refreshToken) {
      await this.refresh()
      res = await doFetch()
    }
    return res
  }

  private async refresh(): Promise<void> {
    if (!this.credentials?.refreshToken) return
    const { refreshXToken } = await import('./x-auth.js')
    const clientId = process.env.OAUTH_X_CLIENT_ID ?? ''
    const clientSecret = process.env.OAUTH_X_CLIENT_SECRET ?? ''
    
    const tokens = await refreshXToken({
      refreshToken: this.credentials.refreshToken,
      clientId,
      clientSecret,
    })

    this.credentials = {
      ...this.credentials,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: tokens.expiresAt,
    }
    
    if (this.publisher) this.publisher.setAccessToken(tokens.accessToken)
    if (this.listener) this.listener.setAccessToken(tokens.accessToken)
    
    // Save to DB if available
    if (this.db) {
      try {
        const { createCredentialStore } = await import('../credential-store.js')
        const encryptionSecret = process.env.OAUTH_ENCRYPTION_SECRET ?? process.env.SESSION_SECRET ?? ''
        const store = createCredentialStore(this.db, encryptionSecret)
        store.save('x', this.credentials)
      } catch (err) {
        console.error('[XConnector] Failed to save refreshed tokens to DB:', err)
      }
    }
  }

  async startListening(config: ListenConfig): Promise<void> {
    if (!this.listener) throw new Error('XConnector: no listener (db required)')
    await this.listener.start(config)
  }

  async stopListening(): Promise<void> {
    await this.listener?.stop()
  }

  onEvent(handler: (event: InboundEvent) => void): void {
    this.listener?.onEvent(handler)
  }
}
