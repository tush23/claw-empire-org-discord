// server/connectors/x/x-listener.ts
import type { DatabaseSync } from 'node:sqlite'
import type { InboundEvent, ListenConfig } from '../types.js'

const X_API_BASE = 'https://api.twitter.com/2'

export class XListener {
  private accessToken: string | null = null
  private pollTimer: ReturnType<typeof setInterval> | null = null
  private eventHandler: ((event: InboundEvent) => void) | null = null
  private db: DatabaseSync
  private userId: string
  private fetchImpl: typeof fetch

  constructor(opts: { db: DatabaseSync; userId: string; fetchImpl?: typeof fetch }) {
    this.db = opts.db
    this.userId = opts.userId
    this.fetchImpl = opts.fetchImpl ?? fetch
  }

  setAccessToken(token: string): void {
    this.accessToken = token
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
    if (config.enableDMs) {
      try { await this.pollDMs() } catch (err) { console.error('[XListener] pollDMs error:', err) }
    }
    if (config.enableMentions) {
      try { await this.pollMentions() } catch (err) { console.error('[XListener] pollMentions error:', err) }
    }
    if (config.enableKeywords && config.keywords.length > 0) {
      try { await this.pollKeywords(config.keywords) } catch (err) { console.error('[XListener] pollKeywords error:', err) }
    }
  }

  private getLastSeenId(eventType: string): string | null {
    const row = this.db.prepare(
      'SELECT last_seen_id FROM connector_listener_state WHERE platform = ? AND event_type = ?'
    ).get('x', eventType) as { last_seen_id: string | null } | undefined
    return row?.last_seen_id ?? null
  }

  private saveLastSeenId(eventType: string, id: string): void {
    this.db.prepare(`
      INSERT INTO connector_listener_state (platform, event_type, last_seen_id, last_polled_at)
      VALUES ('x', ?, ?, ?)
      ON CONFLICT(platform, event_type) DO UPDATE SET last_seen_id = excluded.last_seen_id, last_polled_at = excluded.last_polled_at
    `).run(eventType, id, Date.now())
  }

  private isDuplicate(platform: string, id: string): boolean {
    const row = this.db.prepare(
      'SELECT 1 FROM connector_inbound_events WHERE platform = ? AND id = ?'
    ).get(platform, id)
    return row !== undefined
  }

  private emit(event: InboundEvent): void {
    if (this.isDuplicate('x', event.id)) return
    
    // Persist to prevent future duplicates and for history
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

  private async apiGet(url: string): Promise<any> {
    if (!this.accessToken) throw new Error('XListener: no access token')
    const res = await this.fetchImpl(url, {
      headers: { Authorization: `Bearer ${this.accessToken}` },
    })
    if (!res.ok) {
      const text = await res.text()
      throw Object.assign(new Error(`X API error (${res.status}): ${text}`), {
        statusCode: res.status,
      })
    }
    return res.json()
  }

  private async pollDMs(): Promise<void> {
    const sinceId = this.getLastSeenId('dm')
    const url = new URL(`${X_API_BASE}/dm_events`)
    url.searchParams.set('event_types', 'MessageCreate')
    url.searchParams.set('expansions', 'sender_id')
    url.searchParams.set('dm_event.fields', 'id,text,sender_id,created_at,dm_conversation_id')
    if (sinceId) url.searchParams.set('since_id', sinceId)

    const data = await this.apiGet(url.toString()) as { data?: Array<any> }
    const events = data.data ?? []
    if (events.length === 0) return

    for (const dm of events) {
      this.emit({
        id: dm.id,
        platform: 'x',
        type: 'dm',
        author: dm.sender_id,
        content: dm.text,
        metadata: { dm_conversation_id: dm.dm_conversation_id },
        receivedAt: new Date(dm.created_at),
      })
    }
    this.saveLastSeenId('dm', events[0].id)
  }

  private async pollMentions(): Promise<void> {
    const sinceId = this.getLastSeenId('mention')
    const url = new URL(`${X_API_BASE}/users/${this.userId}/mentions`)
    url.searchParams.set('tweet.fields', 'id,text,author_id,created_at')
    if (sinceId) url.searchParams.set('since_id', sinceId)

    const data = await this.apiGet(url.toString()) as { data?: Array<any> }
    const tweets = data.data ?? []
    if (tweets.length === 0) return

    for (const t of tweets) {
      this.emit({
        id: t.id,
        platform: 'x',
        type: 'mention',
        author: t.author_id ?? 'unknown',
        content: t.text,
        url: `https://twitter.com/i/web/status/${t.id}`,
        metadata: {},
        receivedAt: new Date(t.created_at),
      })
    }
    this.saveLastSeenId('mention', tweets[0].id)
  }

  private async pollKeywords(keywords: string[]): Promise<void> {
    const sinceId = this.getLastSeenId('keyword')
    const query = keywords.map(k => `"${k}"`).join(' OR ')
    const url = new URL(`${X_API_BASE}/tweets/search/recent`)
    url.searchParams.set('query', query)
    url.searchParams.set('tweet.fields', 'id,text,author_id,created_at')
    if (sinceId) url.searchParams.set('since_id', sinceId)

    const data = await this.apiGet(url.toString()) as { data?: Array<any> }
    const tweets = data.data ?? []
    if (tweets.length === 0) return

    for (const t of tweets) {
      this.emit({
        id: t.id,
        platform: 'x',
        type: 'keyword_match',
        author: t.author_id ?? 'unknown',
        content: t.text,
        url: `https://twitter.com/i/web/status/${t.id}`,
        metadata: { matchedKeywords: keywords.filter(k => t.text.toLowerCase().includes(k.toLowerCase())) },
        receivedAt: new Date(t.created_at),
      })
    }
    this.saveLastSeenId('keyword', tweets[0].id)
  }
}
