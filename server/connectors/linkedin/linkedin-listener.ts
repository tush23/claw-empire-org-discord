// server/connectors/linkedin/linkedin-listener.ts
import type { DatabaseSync } from 'node:sqlite'
import type { InboundEvent, ListenConfig } from '../types.js'

export class LinkedInListener {
  private accessToken: string | null = null
  private personId: string | null = null
  private pollTimer: ReturnType<typeof setInterval> | null = null
  private eventHandler: ((event: InboundEvent) => void) | null = null
  private db: DatabaseSync
  private fetchImpl: typeof fetch
  private baseUrl = "https://api.linkedin.com/v2"

  constructor(opts: { db: DatabaseSync; fetchImpl?: typeof fetch }) {
    this.db = opts.db
    this.fetchImpl = opts.fetchImpl ?? fetch
  }

  setCredentials(token: string, personId: string): void {
    this.accessToken = token
    this.personId = personId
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
      console.error('[LinkedInListener] poll error:', err)
    }
  }

  private async pollActivity(): Promise<void> {
    if (!this.accessToken || !this.personId) return
    
    // LinkedIn API for listening usually requires webhook but we can simulate by checking social actions on recent posts
    // For this stub, we return nothing. LinkedIn is largely push-based or requires complex polling of specific shares.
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
