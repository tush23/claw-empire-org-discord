// server/connectors/reddit/reddit-listener.ts
import type { DatabaseSync } from 'node:sqlite'
import type { InboundEvent, ListenConfig } from '../types.js'

const REDDIT_OAUTH_BASE = 'https://oauth.reddit.com'

export class RedditListener {
  private accessToken: string | null = null
  private pollTimer: ReturnType<typeof setInterval> | null = null
  private eventHandler: ((event: InboundEvent) => void) | null = null
  private db: DatabaseSync
  private fetchImpl: typeof fetch

  constructor(opts: { db: DatabaseSync; fetchImpl?: typeof fetch }) {
    this.db = opts.db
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
      try { await this.pollDMs() } catch (err) { console.error('[RedditListener] pollDMs error:', err) }
    }
    if (config.enableMentions) {
      try { await this.pollMentions() } catch (err) { console.error('[RedditListener] pollMentions error:', err) }
    }
    if (config.enableKeywords && config.keywords.length > 0) {
      try { await this.pollKeywords(config.keywords, config.subreddits) } catch (err) { console.error('[RedditListener] pollKeywords error:', err) }
    }
  }

  private getLastSeenId(eventType: string): string | null {
    const row = this.db.prepare(
      'SELECT last_seen_id FROM connector_listener_state WHERE platform = ? AND event_type = ?'
    ).get('reddit', eventType) as { last_seen_id: string | null } | undefined
    return row?.last_seen_id ?? null
  }

  private saveLastSeenId(eventType: string, id: string): void {
    this.db.prepare(`
      INSERT INTO connector_listener_state (platform, event_type, last_seen_id, last_polled_at)
      VALUES ('reddit', ?, ?, ?)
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
    if (this.isDuplicate('reddit', event.id)) return
    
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
    if (!this.accessToken) throw new Error('RedditListener: no access token')
    const res = await this.fetchImpl(url, {
      headers: { 
        Authorization: `Bearer ${this.accessToken}`,
        'User-Agent': 'Claw-Empire/1.0'
      },
    })
    if (!res.ok) {
      const text = await res.text()
      throw Object.assign(new Error(`Reddit API error (${res.status}): ${text}`), {
        statusCode: res.status,
      })
    }
    return res.json()
  }

  private async pollDMs(): Promise<void> {
    const sinceId = this.getLastSeenId('dm')
    const url = new URL(`${REDDIT_OAUTH_BASE}/message/inbox`)
    url.searchParams.set('limit', '25')
    if (sinceId) url.searchParams.set('before', sinceId)

    const data = await this.apiGet(url.toString()) as { data?: { children: Array<any> } }
    const items = data.data?.children ?? []
    if (items.length === 0) return

    for (const item of items) {
      if (item.kind !== 't4') continue // Only private messages
      const msg = item.data
      this.emit({
        id: msg.name,
        platform: 'reddit',
        type: 'dm',
        author: msg.author,
        content: msg.body,
        metadata: { subject: msg.subject },
        receivedAt: new Date(msg.created_utc * 1000),
      })
    }
    this.saveLastSeenId('dm', items[0].data.name)
  }

  private async pollMentions(): Promise<void> {
    const sinceId = this.getLastSeenId('mention')
    const url = new URL(`${REDDIT_OAUTH_BASE}/message/mentions`)
    url.searchParams.set('limit', '25')
    if (sinceId) url.searchParams.set('before', sinceId)

    const data = await this.apiGet(url.toString()) as { data?: { children: Array<any> } }
    const items = data.data?.children ?? []
    if (items.length === 0) return

    for (const item of items) {
      const msg = item.data
      this.emit({
        id: msg.name,
        platform: 'reddit',
        type: 'mention',
        author: msg.author,
        content: msg.body,
        url: msg.context ? `https://www.reddit.com${msg.context}` : undefined,
        metadata: { subreddit: msg.subreddit },
        receivedAt: new Date(msg.created_utc * 1000),
      })
    }
    this.saveLastSeenId('mention', items[0].data.name)
  }

  private async pollKeywords(keywords: string[], subreddits?: string[]): Promise<void> {
    const sinceId = this.getLastSeenId('keyword')
    const query = keywords.map(k => `"${k}"`).join(' OR ')
    
    // If subreddits specified, search within them; otherwise search all of Reddit
    const searchBase = subreddits && subreddits.length > 0
      ? `${REDDIT_OAUTH_BASE}/r/${subreddits.join('+')}/search`
      : `${REDDIT_OAUTH_BASE}/search`
    const url = new URL(searchBase)
    if (subreddits && subreddits.length > 0) url.searchParams.set('restrict_sr', 'true')
    url.searchParams.set('q', query)
    url.searchParams.set('sort', 'new')
    url.searchParams.set('limit', '25')
    if (sinceId) url.searchParams.set('before', sinceId)

    const data = await this.apiGet(url.toString()) as { data?: { children: Array<any> } }
    const items = data.data?.children ?? []
    if (items.length === 0) return

    for (const item of items) {
      if (item.kind !== 't3') continue // Only posts
      const post = item.data
      this.emit({
        id: post.name,
        platform: 'reddit',
        type: 'keyword_match',
        author: post.author,
        content: post.title + '\n' + post.selftext,
        url: `https://www.reddit.com${post.permalink}`,
        metadata: { subreddit: post.subreddit },
        receivedAt: new Date(post.created_utc * 1000),
      })
    }
    this.saveLastSeenId('keyword', items[0].data.name)
  }
}
