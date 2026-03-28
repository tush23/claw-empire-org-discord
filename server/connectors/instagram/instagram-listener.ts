// server/connectors/instagram/instagram-listener.ts
import type { DatabaseSync } from 'node:sqlite'
import type { InboundEvent, ListenConfig } from '../types.js'

export class InstagramListener {
  private accessToken: string | null = null
  private businessAccountId: string | null = null
  private pollTimer: ReturnType<typeof setInterval> | null = null
  private eventHandler: ((event: InboundEvent) => void) | null = null
  private db: DatabaseSync
  private fetchImpl: typeof fetch
  private baseUrl = "https://graph.facebook.com/v22.0"

  constructor(opts: { db: DatabaseSync; fetchImpl?: typeof fetch }) {
    this.db = opts.db
    this.fetchImpl = opts.fetchImpl ?? fetch
  }

  setCredentials(token: string, accountId: string): void {
    this.accessToken = token
    this.businessAccountId = accountId
  }

  onEvent(handler: (event: InboundEvent) => void): void {
    this.eventHandler = handler
  }

  async start(config: ListenConfig): Promise<void> {
    this.pollTimer = setInterval(() => {
      void this.poll(config)
    }, config.pollIntervalMs)
  }

  async stop(): Promise<void> {
    if (this.pollTimer) {
      clearInterval(this.pollTimer)
      this.pollTimer = null
    }
  }

  private async poll(config: ListenConfig): Promise<void> {
    try {
      await this.pollActivity()
    } catch (err) {
      console.error('[InstagramListener] poll error:', err)
    }
  }

  private async pollActivity(): Promise<void> {
    if (!this.accessToken || !this.businessAccountId) return
    
    // Fetch media to look for mentions or new posts
    const res = await fetch(`${this.baseUrl}/${this.businessAccountId}/media?fields=id,caption,timestamp,permalink,owner&access_token=${this.accessToken}`)
    if (!res.ok) return

    const json = await res.json() as { data: any[] }
    for (const item of json.data || []) {
      if (this.isDuplicate('instagram', item.id)) continue

      this.emit({
        id: item.id,
        platform: 'instagram',
        type: 'mention', // Simplified: treat new media as potential engagement point
        author: item.owner?.id || 'unknown',
        content: item.caption || '',
        url: item.permalink,
        metadata: {},
        receivedAt: new Date(item.timestamp),
      })
    }
  }

  private isDuplicate(platform: string, id: string): boolean {
    const row = this.db.prepare(
      'SELECT 1 FROM connector_inbound_events WHERE platform = ? AND id = ?'
    ).get(platform, id)
    return row !== undefined
  }

  private emit(event: InboundEvent): void {
    this.db.prepare(`
      INSERT INTO connector_inbound_events (id, platform, type, author, content, url, metadata_json, received_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(platform, id) DO NOTHING
    `).run(
      event.id,
      event.platform,
      event.type,
      event.author,
      event.content,
      event.url ?? null,
      JSON.stringify(event.metadata),
      event.receivedAt.getTime()
    )

    this.eventHandler?.(event)
  }
}
