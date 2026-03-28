# Social Media Connectors — Phase 2: X, Reddit, Inbound Router & Approval Flow

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement X (Twitter) and Reddit connectors (auth, publish, listen), InboundRouter (platform events → tasks), ApprovalFlow (draft → Discord/UI approve → publish), Lens weekly cron, and publish queue processor.

**Prerequisite:** Phase 1 plan complete (foundation, DB schema, registry, credential store all in place).

**Architecture:** Each platform is an isolated module implementing `IConnector`. Listeners poll using cursor-based pagination stored in `connector_listener_state`. `InboundRouter` deduplicates via `connector_inbound_events` primary key. `ApprovalFlow` uses an atomic `UPDATE WHERE status='pending_approval'` to handle concurrent UI + Discord approvals.

**Tech Stack:** TypeScript, node:sqlite (DatabaseSync), node:crypto, vitest, msw

---

## File Map

### Created (Phase 2)
- `server/connectors/x/x-types.ts`
- `server/connectors/x/x-auth.ts` — OAuth 2.0 PKCE helpers
- `server/connectors/x/x-publisher.ts` — Tweet / reply via X API v2
- `server/connectors/x/x-listener.ts` — Poll DMs, mentions, keyword search
- `server/connectors/x/x-connector.ts` — IConnector implementation
- `server/connectors/reddit/reddit-types.ts`
- `server/connectors/reddit/reddit-auth.ts` — OAuth 2.0 (confidential client)
- `server/connectors/reddit/reddit-publisher.ts` — Submit post, comment
- `server/connectors/reddit/reddit-listener.ts` — Poll inbox, mentions, search
- `server/connectors/reddit/reddit-connector.ts` — IConnector implementation
- `server/connectors/inbound-router.ts` — Events → Tasks, dedup, auto-assign
- `server/connectors/approval-flow.ts` — Draft lifecycle (create/approve/reject/publish)
- `server/connectors/lens-cron.ts` — Weekly Lens analytics task creator

### Modified (Phase 2)
- `server/connectors/registry.ts` — Add x, reddit to createConnector factory
- `server/modules/lifecycle.ts` — Start lens cron, publish queue processor
- `server/messenger/discord-receiver.ts` — Handle ✅/❌ reactions for draft approval

### Test Files (Phase 2)
- `server/connectors/x/x-publisher.test.ts`
- `server/connectors/x/x-listener.test.ts`
- `server/connectors/reddit/reddit-publisher.test.ts`
- `server/connectors/reddit/reddit-listener.test.ts`
- `server/connectors/inbound-router.test.ts`
- `server/connectors/approval-flow.test.ts`

---

## Task 14: X Types + Auth

**Files:**
- Create: `server/connectors/x/x-types.ts`
- Create: `server/connectors/x/x-auth.ts`

- [ ] **Step 1: Create x-types.ts**

```typescript
// server/connectors/x/x-types.ts

export interface XTweet {
  id: string
  text: string
  author_id: string
  created_at: string
  conversation_id?: string
}

export interface XDMEvent {
  id: string
  text: string
  sender_id: string
  created_at: string
  dm_conversation_id: string
}

export interface XMention {
  id: string
  text: string
  author_id?: string
  created_at: string
}

export interface XCreateTweetRequest {
  text: string
  reply?: { in_reply_to_tweet_id: string }
}

export interface XCreateTweetResponse {
  data: { id: string; text: string }
}

export interface XTokenResponse {
  access_token: string
  refresh_token?: string
  expires_in: number
  scope: string
  token_type: string
}
```

- [ ] **Step 2: Create x-auth.ts**

```typescript
// server/connectors/x/x-auth.ts
import { createHash, randomBytes } from 'node:crypto'

// X API v2 OAuth 2.0 PKCE constants
export const X_AUTH_URL = 'https://twitter.com/i/oauth2/authorize'
export const X_TOKEN_URL = 'https://api.twitter.com/2/oauth2/token'
export const X_REQUIRED_SCOPES = [
  'tweet.read', 'tweet.write',
  'dm.read', 'dm.write',
  'users.read',
  'offline.access',
]

export interface XPKCEPair {
  verifier: string
  challenge: string
}

/** Generate PKCE verifier and challenge for X OAuth 2.0 PKCE flow */
export async function generatePKCE(): Promise<XPKCEPair> {
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier, 'ascii').digest('base64url')
  return { verifier, challenge }
}

/** Build the authorization URL for X OAuth */
export function buildXAuthUrl(params: {
  clientId: string
  redirectUri: string
  state: string
  challenge: string
}): string {
  const url = new URL(X_AUTH_URL)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('client_id', params.clientId)
  url.searchParams.set('redirect_uri', params.redirectUri)
  url.searchParams.set('scope', X_REQUIRED_SCOPES.join(' '))
  url.searchParams.set('state', params.state)
  url.searchParams.set('code_challenge', params.challenge)
  url.searchParams.set('code_challenge_method', 'S256')
  return url.toString()
}

/** Exchange authorization code for access/refresh tokens */
export async function exchangeXCode(params: {
  code: string
  verifier: string
  clientId: string
  clientSecret: string
  redirectUri: string
  fetchImpl?: typeof fetch
}): Promise<{ accessToken: string; refreshToken: string; expiresAt: Date; scopes: string[] }> {
  const fetchFn = params.fetchImpl ?? fetch
  const body = new URLSearchParams({
    code: params.code,
    grant_type: 'authorization_code',
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    code_verifier: params.verifier,
  })

  const credentials = Buffer.from(`${params.clientId}:${params.clientSecret}`).toString('base64')
  const res = await fetchFn(X_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${credentials}`,
    },
    body: body.toString(),
  })

  if (!res.ok) {
    const text = await res.text()
    throw Object.assign(new Error(`X token exchange failed: ${text}`), { statusCode: res.status })
  }

  const data = await res.json() as { access_token: string; refresh_token: string; expires_in: number; scope: string }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: new Date(Date.now() + data.expires_in * 1000),
    scopes: data.scope.split(' '),
  }
}

/** Refresh X access token using refresh_token grant */
export async function refreshXToken(params: {
  refreshToken: string
  clientId: string
  clientSecret: string
  fetchImpl?: typeof fetch
}): Promise<{ accessToken: string; refreshToken: string; expiresAt: Date }> {
  const fetchFn = params.fetchImpl ?? fetch
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: params.refreshToken,
    client_id: params.clientId,
  })
  const credentials = Buffer.from(`${params.clientId}:${params.clientSecret}`).toString('base64')
  const res = await fetchFn(X_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${credentials}`,
    },
    body: body.toString(),
  })

  if (!res.ok) {
    const text = await res.text()
    throw Object.assign(new Error(`X token refresh failed: ${text}`), { statusCode: res.status })
  }

  const data = await res.json() as { access_token: string; refresh_token: string; expires_in: number }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: new Date(Date.now() + data.expires_in * 1000),
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add server/connectors/x/x-types.ts server/connectors/x/x-auth.ts
git commit -m "feat(connectors/x): add X OAuth 2.0 PKCE auth helpers"
```

---

## Task 15: X Publisher

**Files:**
- Create: `server/connectors/x/x-publisher.ts`
- Create: `server/connectors/x/x-publisher.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// server/connectors/x/x-publisher.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { XPublisher } from './x-publisher.js'
import type { ContentDraft } from '../types.js'

const mockFetch = vi.fn()

const baseDraft: ContentDraft = {
  id: 'draft_1',
  platform: 'x',
  agentId: 'agent_1',
  taskId: 'task_1',
  content: 'Hello LawUnbox community! #legaltech',
  metadata: {},
}

describe('XPublisher', () => {
  let publisher: XPublisher

  beforeEach(() => {
    publisher = new XPublisher({ fetchImpl: mockFetch })
    publisher.setAccessToken('test-access-token')
    vi.clearAllMocks()
  })

  it('posts a tweet and returns PublishResult', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ data: { id: '1234567890', text: baseDraft.content } }),
    })

    const result = await publisher.publish(baseDraft)

    expect(mockFetch).toHaveBeenCalledOnce()
    const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.twitter.com/2/tweets')
    expect(options.method).toBe('POST')
    expect(JSON.parse(options.body as string)).toMatchObject({ text: baseDraft.content })
    expect(result.platformPostId).toBe('1234567890')
    expect(result.platformPostUrl).toContain('1234567890')
  })

  it('posts a reply with in_reply_to_tweet_id when replyTo is set', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ data: { id: '9999', text: 'reply' } }),
    })

    const replyDraft: ContentDraft = { ...baseDraft, replyTo: 'tweet_parent_123' }
    await publisher.publish(replyDraft)

    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string) as { reply?: { in_reply_to_tweet_id: string } }
    expect(body.reply?.in_reply_to_tweet_id).toBe('tweet_parent_123')
  })

  it('throws ApiError with statusCode on 403', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 403,
      text: async () => 'forbidden',
    })

    await expect(publisher.publish(baseDraft)).rejects.toMatchObject({ statusCode: 403 })
  })

  it('throws ApiError with statusCode on 429', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 429,
      headers: { get: () => '60' },
      text: async () => 'rate limited',
    })

    await expect(publisher.publish(baseDraft)).rejects.toMatchObject({ statusCode: 429, retryAfter: 60 })
  })
})
```

- [ ] **Step 2: Run to verify it fails**

```bash
npx vitest run server/connectors/x/x-publisher.test.ts
```

Expected: FAIL

- [ ] **Step 3: Create x-publisher.ts**

```typescript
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
```

- [ ] **Step 4: Run tests**

```bash
npx vitest run server/connectors/x/x-publisher.test.ts
```

Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add server/connectors/x/x-publisher.ts server/connectors/x/x-publisher.test.ts
git commit -m "feat(connectors/x): add XPublisher with tweet and reply support"
```

---

## Task 16: X Listener

**Files:**
- Create: `server/connectors/x/x-listener.ts`
- Create: `server/connectors/x/x-listener.test.ts`

- [ ] **Step 1: Write failing test**

```typescript
// server/connectors/x/x-listener.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { XListener } from './x-listener.js'
import type { InboundEvent, ListenConfig } from '../types.js'

function makeTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE connector_listener_state (
      platform TEXT NOT NULL, event_type TEXT NOT NULL,
      last_seen_id TEXT, last_polled_at INTEGER,
      PRIMARY KEY (platform, event_type)
    )
  `)
  return db
}

const defaultConfig: ListenConfig = {
  enableDMs: true, enableMentions: true, enableKeywords: true,
  keywords: ['lawunbox'], pollIntervalMs: 100,
}

describe('XListener', () => {
  let listener: XListener
  let mockFetch: ReturnType<typeof vi.fn>
  let capturedEvents: InboundEvent[]

  beforeEach(() => {
    vi.useFakeTimers()
    mockFetch = vi.fn()
    capturedEvents = []
    listener = new XListener({ fetchImpl: mockFetch, db: makeTestDb(), userId: 'my_user_id' })
    listener.setAccessToken('test-token')
    listener.onEvent(event => capturedEvents.push(event))
  })

  afterEach(async () => {
    await listener.stop()
    vi.useRealTimers()
  })

  it('emits InboundEvent for new DM', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [{
          id: 'dm_001', text: 'Hello LawUnbox',
          sender_id: 'user_abc', created_at: new Date().toISOString(),
          dm_conversation_id: 'conv_1',
        }],
      }),
    })

    await listener.start({ ...defaultConfig, enableMentions: false, enableKeywords: false })
    await vi.advanceTimersByTimeAsync(150)

    expect(capturedEvents).toHaveLength(1)
    expect(capturedEvents[0].type).toBe('dm')
    expect(capturedEvents[0].author).toBe('user_abc')
    expect(capturedEvents[0].content).toBe('Hello LawUnbox')
    expect(capturedEvents[0].id).toBe('dm_001')
  })

  it('deduplicates: same event ID not emitted twice', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [{ id: 'dm_001', text: 'Hi', sender_id: 'userA', created_at: new Date().toISOString(), dm_conversation_id: 'c1' }],
      }),
    })

    await listener.start({ ...defaultConfig, enableMentions: false, enableKeywords: false })
    await vi.advanceTimersByTimeAsync(250) // two poll cycles

    expect(capturedEvents).toHaveLength(1) // only once despite two polls
  })

  it('stop() clears the interval', async () => {
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({ data: [] }) })
    await listener.start(defaultConfig)
    await listener.stop()
    const callCount = mockFetch.mock.calls.length
    await vi.advanceTimersByTimeAsync(500)
    expect(mockFetch.mock.calls.length).toBe(callCount) // no more calls after stop
  })

  it('respects enableDMs toggle', async () => {
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({ data: [] }) })
    await listener.start({ ...defaultConfig, enableDMs: false, enableMentions: false, enableKeywords: false })
    await vi.advanceTimersByTimeAsync(150)
    expect(mockFetch).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run to verify it fails**

```bash
npx vitest run server/connectors/x/x-listener.test.ts
```

- [ ] **Step 3: Create x-listener.ts**

```typescript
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
    const tasks: Array<() => Promise<void>> = []
    if (config.enableDMs) tasks.push(() => this.pollDMs())
    if (config.enableMentions) tasks.push(() => this.pollMentions())
    if (config.enableKeywords && config.keywords.length > 0) {
      tasks.push(() => this.pollKeywords(config.keywords))
    }
    for (const task of tasks) {
      try { await task() } catch (err) { console.error('[XListener] poll error:', err) }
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
    this.eventHandler?.(event)
  }

  private async apiGet(url: string): Promise<unknown> {
    if (!this.accessToken) throw new Error('XListener: no access token')
    const res = await this.fetchImpl(url, {
      headers: { Authorization: `Bearer ${this.accessToken}` },
    })
    if (!res.ok) {
      const text = await res.text()
      throw Object.assign(new Error(`X API error (${res.status}): ${text}`), {
        statusCode: res.status,
        retryAfter: res.headers?.get('retry-after') ? Number(res.headers.get('retry-after')) : undefined,
      })
    }
    return res.json()
  }

  private async pollDMs(): Promise<void> {
    const sinceId = this.getLastSeenId('dm')
    const url = new URL(`${X_API_BASE}/dm_conversations`)
    url.searchParams.set('dm_event.fields', 'id,text,sender_id,created_at,dm_conversation_id')
    if (sinceId) url.searchParams.set('since_id', sinceId)

    const data = await this.apiGet(url.toString()) as { data?: Array<{ id: string; text: string; sender_id: string; created_at: string; dm_conversation_id: string }> }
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
    this.saveLastSeenId('dm', events[0].id) // Most recent first
  }

  private async pollMentions(): Promise<void> {
    const sinceId = this.getLastSeenId('mention')
    const url = new URL(`${X_API_BASE}/users/${this.userId}/mentions`)
    url.searchParams.set('tweet.fields', 'id,text,author_id,created_at')
    if (sinceId) url.searchParams.set('since_id', sinceId)

    const data = await this.apiGet(url.toString()) as { data?: Array<{ id: string; text: string; author_id?: string; created_at: string }> }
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

    const data = await this.apiGet(url.toString()) as { data?: Array<{ id: string; text: string; author_id?: string; created_at: string }> }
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
```

- [ ] **Step 4: Run tests**

```bash
npx vitest run server/connectors/x/x-listener.test.ts
```

Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add server/connectors/x/x-listener.ts server/connectors/x/x-listener.test.ts
git commit -m "feat(connectors/x): add XListener with DM, mention, keyword polling"
```

---

## Task 17: XConnector

**Files:**
- Create: `server/connectors/x/x-connector.ts`

- [ ] **Step 1: Create x-connector.ts**

```typescript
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
  readonly capabilities: ConnectorCapability[] = ['publish', 'listen_dm', 'listen_mention', 'listen_keyword']

  private publisher: XPublisher | null = null
  private listener: XListener | null = null
  private db: DatabaseSync | null = null
  private connected = false
  private accountHandle = ''

  constructor(opts?: { db?: DatabaseSync }) {
    this.db = opts?.db ?? null
  }

  async connect(credentials: ConnectorCredentials): Promise<void> {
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
  }

  async healthCheck(): Promise<ConnectorHealth> {
    if (!this.connected) {
      return { status: 'error', errorMessage: 'not connected', lastCheckedAt: new Date() }
    }
    return { status: 'healthy', accountHandle: this.accountHandle, lastCheckedAt: new Date() }
  }

  async publish(draft: ContentDraft): Promise<PublishResult> {
    if (!this.publisher) throw new Error('XConnector: not connected')
    return this.publisher.publish(draft)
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
```

- [ ] **Step 2: Update registry factory**

In `server/connectors/registry.ts`, update `createConnector`:

```typescript
export function createConnector(platform: ConnectorPlatform): IConnector {
  switch (platform) {
    case 'x': {
      const { XConnector } = require('./x/x-connector.js') as typeof import('./x/x-connector.js')
      return new XConnector()
    }
    case 'reddit': {
      const { RedditConnector } = require('./reddit/reddit-connector.js') as typeof import('./reddit/reddit-connector.js')
      return new RedditConnector()
    }
    case 'google-sheets': {
      const { SheetsConnector } = require('./google-sheets/sheets-connector.js') as typeof import('./google-sheets/sheets-connector.js')
      return new SheetsConnector()
    }
    default:
      throw new Error(`Unknown connector platform: ${platform}`)
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add server/connectors/x/x-connector.ts server/connectors/registry.ts
git commit -m "feat(connectors/x): add XConnector IConnector implementation, update factory"
```

---

## Task 18: Reddit Connector (Auth + Publisher + Listener + Connector)

**Files:**
- Create: `server/connectors/reddit/reddit-types.ts`
- Create: `server/connectors/reddit/reddit-auth.ts`
- Create: `server/connectors/reddit/reddit-publisher.ts`
- Create: `server/connectors/reddit/reddit-listener.ts`
- Create: `server/connectors/reddit/reddit-connector.ts`
- Create: `server/connectors/reddit/reddit-publisher.test.ts`
- Create: `server/connectors/reddit/reddit-listener.test.ts`

- [ ] **Step 1: Create reddit-types.ts**

```typescript
// server/connectors/reddit/reddit-types.ts

export interface RedditPost {
  id: string
  name: string         // fullname: t3_id
  title: string
  selftext: string
  author: string
  subreddit: string
  url: string
  score: number
  num_comments: number
  created_utc: number
}

export interface RedditMessage {
  id: string
  name: string         // fullname: t4_id
  subject: string
  body: string
  author: string
  subreddit: string | null
  created_utc: number
}

export interface RedditTokenResponse {
  access_token: string
  token_type: string
  expires_in: number
  refresh_token: string
  scope: string
}
```

- [ ] **Step 2: Create reddit-auth.ts**

```typescript
// server/connectors/reddit/reddit-auth.ts

export const REDDIT_AUTH_URL = 'https://www.reddit.com/api/v1/authorize'
export const REDDIT_TOKEN_URL = 'https://www.reddit.com/api/v1/access_token'
export const REDDIT_REQUIRED_SCOPES = ['identity', 'submit', 'read', 'privatemessages', 'history', 'subscribe']

export function buildRedditAuthUrl(params: {
  clientId: string
  redirectUri: string
  state: string
}): string {
  const url = new URL(REDDIT_AUTH_URL)
  url.searchParams.set('client_id', params.clientId)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('state', params.state)
  url.searchParams.set('redirect_uri', params.redirectUri)
  url.searchParams.set('duration', 'permanent')
  url.searchParams.set('scope', REDDIT_REQUIRED_SCOPES.join(' '))
  return url.toString()
}

export async function exchangeRedditCode(params: {
  code: string
  clientId: string
  clientSecret: string
  redirectUri: string
  fetchImpl?: typeof fetch
}): Promise<{ accessToken: string; refreshToken: string; expiresAt: Date; scopes: string[] }> {
  const fetchFn = params.fetchImpl ?? fetch
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: params.code,
    redirect_uri: params.redirectUri,
  })
  const credentials = Buffer.from(`${params.clientId}:${params.clientSecret}`).toString('base64')
  const res = await fetchFn(REDDIT_TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'Claw-Empire/1.0',
    },
    body: body.toString(),
  })

  if (!res.ok) {
    const text = await res.text()
    throw Object.assign(new Error(`Reddit token exchange failed: ${text}`), { statusCode: res.status })
  }

  const data = await res.json() as { access_token: string; refresh_token: string; expires_in: number; scope: string }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: new Date(Date.now() + data.expires_in * 1000),
    scopes: data.scope.split(' '),
  }
}

export async function refreshRedditToken(params: {
  refreshToken: string
  clientId: string
  clientSecret: string
  fetchImpl?: typeof fetch
}): Promise<{ accessToken: string; expiresAt: Date }> {
  const fetchFn = params.fetchImpl ?? fetch
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: params.refreshToken,
  })
  const credentials = Buffer.from(`${params.clientId}:${params.clientSecret}`).toString('base64')
  const res = await fetchFn(REDDIT_TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'Claw-Empire/1.0',
    },
    body: body.toString(),
  })

  if (!res.ok) {
    const text = await res.text()
    throw Object.assign(new Error(`Reddit token refresh failed: ${text}`), { statusCode: res.status })
  }

  const data = await res.json() as { access_token: string; expires_in: number }
  return {
    accessToken: data.access_token,
    expiresAt: new Date(Date.now() + data.expires_in * 1000),
  }
}
```

- [ ] **Step 3: Write reddit-publisher.test.ts**

```typescript
// server/connectors/reddit/reddit-publisher.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { RedditPublisher } from './reddit-publisher.js'
import type { ContentDraft } from '../types.js'

const mockFetch = vi.fn()

const baseDraft: ContentDraft = {
  id: 'draft_1', platform: 'reddit', agentId: 'agent_1', taskId: 'task_1',
  content: 'This is a test post about legaltech.',
  metadata: { subreddit: 'legaltech', title: 'LawUnbox Update' },
}

describe('RedditPublisher', () => {
  let publisher: RedditPublisher

  beforeEach(() => {
    publisher = new RedditPublisher({ fetchImpl: mockFetch })
    publisher.setAccessToken('reddit-access-token')
    vi.clearAllMocks()
  })

  it('submits a post and returns PublishResult', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ json: { data: { url: 'https://reddit.com/r/legaltech/comments/abc123', id: 'abc123' } } }),
    })

    const result = await publisher.publish(baseDraft)

    const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit]
    expect(url).toContain('reddit.com/api/submit')
    expect(options.method).toBe('POST')
    const body = new URLSearchParams(options.body as string)
    expect(body.get('sr')).toBe('legaltech')
    expect(body.get('kind')).toBe('self')
    expect(body.get('text')).toBe(baseDraft.content)
    expect(result.platformPostId).toBe('abc123')
    expect(result.platformPostUrl).toContain('abc123')
  })

  it('throws on 403', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 403, text: async () => 'forbidden' })
    await expect(publisher.publish(baseDraft)).rejects.toMatchObject({ statusCode: 403 })
  })
})
```

- [ ] **Step 4: Run test to verify it fails**

```bash
npx vitest run server/connectors/reddit/reddit-publisher.test.ts
```

- [ ] **Step 5: Create reddit-publisher.ts**

```typescript
// server/connectors/reddit/reddit-publisher.ts
import type { ContentDraft, PublishResult } from '../types.js'

const REDDIT_API_BASE = 'https://oauth.reddit.com'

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

    const meta = draft.metadata as { subreddit?: string; title?: string }
    const subreddit = meta.subreddit ?? 'test'
    const title = meta.title ?? draft.content.slice(0, 100)

    const body = new URLSearchParams({
      sr: subreddit,
      kind: 'self',
      title,
      text: draft.content,
      resubmit: 'true',
      nsfw: 'false',
    })

    const res = await this.fetchImpl(`${REDDIT_API_BASE}/api/submit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Claw-Empire/1.0',
      },
      body: body.toString(),
    })

    if (!res.ok) {
      const text = await res.text()
      throw Object.assign(new Error(`Reddit publish failed (${res.status}): ${text}`), { statusCode: res.status })
    }

    const data = await res.json() as { json: { data: { url: string; id: string } } }
    const postUrl = data.json.data.url
    const postId = data.json.data.id
    return {
      platformPostId: postId,
      platformPostUrl: postUrl,
      publishedAt: new Date(),
      metadata: { subreddit },
    }
  }
}
```

- [ ] **Step 6: Run reddit-publisher test**

```bash
npx vitest run server/connectors/reddit/reddit-publisher.test.ts
```

Expected: PASS (2 tests)

- [ ] **Step 7: Create reddit-listener.ts + test**

```typescript
// server/connectors/reddit/reddit-listener.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { RedditListener } from './reddit-listener.js'
import type { InboundEvent, ListenConfig } from '../types.js'

function makeTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(`CREATE TABLE connector_listener_state (platform TEXT NOT NULL, event_type TEXT NOT NULL, last_seen_id TEXT, last_polled_at INTEGER, PRIMARY KEY (platform, event_type))`)
  db.exec(`CREATE TABLE connector_inbound_events (id TEXT NOT NULL, platform TEXT NOT NULL, type TEXT NOT NULL, author TEXT NOT NULL, content TEXT NOT NULL, url TEXT, task_id TEXT, metadata_json TEXT, received_at INTEGER, PRIMARY KEY (platform, id))`)
  return db
}

const defaultConfig: ListenConfig = { enableDMs: true, enableMentions: false, enableKeywords: false, keywords: [], pollIntervalMs: 100 }

describe('RedditListener', () => {
  let listener: RedditListener
  let mockFetch: ReturnType<typeof vi.fn>
  let events: InboundEvent[]

  beforeEach(() => {
    vi.useFakeTimers()
    mockFetch = vi.fn()
    events = []
    listener = new RedditListener({ db: makeTestDb(), fetchImpl: mockFetch })
    listener.setAccessToken('reddit-token')
    listener.onEvent(e => events.push(e))
  })

  afterEach(async () => {
    await listener.stop()
    vi.useRealTimers()
  })

  it('emits InboundEvent for new inbox DM', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          children: [{
            data: {
              id: 'msg_001', name: 't4_msg001', subject: 'Hello', body: 'Hi LawUnbox!',
              author: 'reddit_user_1', subreddit: null, created_utc: Date.now() / 1000,
            },
          }],
        },
      }),
    })

    await listener.start(defaultConfig)
    await vi.advanceTimersByTimeAsync(150)

    expect(events).toHaveLength(1)
    expect(events[0].type).toBe('dm')
    expect(events[0].author).toBe('reddit_user_1')
    expect(events[0].id).toBe('msg_001')
  })

  it('deduplicates same message id', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: { children: [{ data: { id: 'msg_001', name: 't4_msg001', subject: 'Hi', body: 'Hi', author: 'u1', subreddit: null, created_utc: 1 } }] },
      }),
    })

    await listener.start(defaultConfig)
    await vi.advanceTimersByTimeAsync(250)

    expect(events).toHaveLength(1)
  })
})
```

```typescript
// server/connectors/reddit/reddit-listener.ts
import type { DatabaseSync } from 'node:sqlite'
import type { InboundEvent, ListenConfig } from '../types.js'

const REDDIT_API_BASE = 'https://oauth.reddit.com'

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
    this.pollTimer = setInterval(() => void this.poll(config), config.pollIntervalMs)
  }

  async stop(): Promise<void> {
    if (this.pollTimer) { clearInterval(this.pollTimer); this.pollTimer = null }
  }

  private isDuplicate(id: string): boolean {
    return !!this.db.prepare('SELECT 1 FROM connector_inbound_events WHERE platform = ? AND id = ?').get('reddit', id)
  }

  private emit(event: InboundEvent): void {
    if (this.isDuplicate(event.id)) return
    this.eventHandler?.(event)
  }

  private async apiGet(path: string): Promise<unknown> {
    if (!this.accessToken) throw new Error('RedditListener: no access token')
    const res = await this.fetchImpl(`${REDDIT_API_BASE}${path}`, {
      headers: { Authorization: `Bearer ${this.accessToken}`, 'User-Agent': 'Claw-Empire/1.0' },
    })
    if (!res.ok) throw Object.assign(new Error(`Reddit API ${res.status}`), { statusCode: res.status })
    return res.json()
  }

  private async poll(config: ListenConfig): Promise<void> {
    if (config.enableDMs) await this.pollInbox().catch(e => console.error('[RedditListener] inbox error:', e))
    if (config.enableMentions) await this.pollMentions().catch(e => console.error('[RedditListener] mentions error:', e))
    if (config.enableKeywords && config.keywords.length > 0) {
      await this.pollKeywords(config.keywords).catch(e => console.error('[RedditListener] keywords error:', e))
    }
  }

  private async pollInbox(): Promise<void> {
    const data = await this.apiGet('/message/inbox?mark=false&limit=25') as {
      data: { children: Array<{ data: { id: string; name: string; subject: string; body: string; author: string; subreddit: string | null; created_utc: number } }> }
    }
    for (const child of data.data.children) {
      const msg = child.data
      if (!msg.name.startsWith('t4_')) continue // Only private messages
      this.emit({
        id: msg.id,
        platform: 'reddit',
        type: 'dm',
        author: msg.author,
        content: `${msg.subject}: ${msg.body}`,
        metadata: { name: msg.name, subject: msg.subject },
        receivedAt: new Date(msg.created_utc * 1000),
      })
    }
  }

  private async pollMentions(): Promise<void> {
    const data = await this.apiGet('/message/mentions?limit=25') as {
      data: { children: Array<{ data: { id: string; body: string; author: string; context: string; created_utc: number } }> }
    }
    for (const child of data.data.children) {
      const msg = child.data
      this.emit({
        id: msg.id,
        platform: 'reddit',
        type: 'mention',
        author: msg.author,
        content: msg.body,
        url: `https://reddit.com${msg.context}`,
        metadata: {},
        receivedAt: new Date(msg.created_utc * 1000),
      })
    }
  }

  private async pollKeywords(keywords: string[]): Promise<void> {
    for (const keyword of keywords) {
      const data = await this.apiGet(`/search?q=${encodeURIComponent(keyword)}&sort=new&limit=10&type=link,comment`) as {
        data: { children: Array<{ data: { id: string; selftext?: string; title?: string; body?: string; author: string; url?: string; permalink: string; created_utc: number } }> }
      }
      for (const child of data.data.children) {
        const post = child.data
        const content = post.selftext ?? post.body ?? post.title ?? ''
        this.emit({
          id: post.id,
          platform: 'reddit',
          type: 'keyword_match',
          author: post.author,
          content,
          url: `https://reddit.com${post.permalink}`,
          metadata: { keyword },
          receivedAt: new Date(post.created_utc * 1000),
        })
      }
    }
  }
}
```

- [ ] **Step 8: Create reddit-connector.ts**

```typescript
// server/connectors/reddit/reddit-connector.ts
import type { DatabaseSync } from 'node:sqlite'
import type {
  IConnector, ConnectorPlatform, ConnectorCapability,
  ConnectorCredentials, ConnectorHealth,
  ContentDraft, PublishResult, ListenConfig, InboundEvent,
} from '../types.js'
import { RedditPublisher } from './reddit-publisher.js'
import { RedditListener } from './reddit-listener.js'

export class RedditConnector implements IConnector {
  readonly platform: ConnectorPlatform = 'reddit'
  readonly capabilities: ConnectorCapability[] = ['publish', 'listen_dm', 'listen_mention', 'listen_keyword']

  private publisher: RedditPublisher | null = null
  private listener: RedditListener | null = null
  private db: DatabaseSync | null = null
  private connected = false
  private accountHandle = ''

  constructor(opts?: { db?: DatabaseSync }) {
    this.db = opts?.db ?? null
  }

  async connect(credentials: ConnectorCredentials): Promise<void> {
    this.accountHandle = credentials.accountHandle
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
  }

  async healthCheck(): Promise<ConnectorHealth> {
    if (!this.connected) return { status: 'error', errorMessage: 'not connected', lastCheckedAt: new Date() }
    return { status: 'healthy', accountHandle: this.accountHandle, lastCheckedAt: new Date() }
  }

  async publish(draft: ContentDraft): Promise<PublishResult> {
    if (!this.publisher) throw new Error('RedditConnector: not connected')
    return this.publisher.publish(draft)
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
```

- [ ] **Step 9: Run all Reddit tests**

```bash
npx vitest run server/connectors/reddit/
```

Expected: PASS (4 tests)

- [ ] **Step 10: Commit**

```bash
git add server/connectors/reddit/ server/connectors/x/x-connector.ts server/connectors/registry.ts
git commit -m "feat(connectors): add Reddit connector (auth, publisher, listener) and update factory"
```

---

## Task 19: InboundRouter

**Files:**
- Create: `server/connectors/inbound-router.ts`
- Create: `server/connectors/inbound-router.test.ts`

- [ ] **Step 1: Write failing test**

```typescript
// server/connectors/inbound-router.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { createInboundRouter } from './inbound-router.js'
import type { InboundEvent } from './types.js'

function makeTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE departments (id TEXT PRIMARY KEY, name TEXT, slug TEXT);
    CREATE TABLE agents (id TEXT PRIMARY KEY, name TEXT, department_id TEXT);
    CREATE TABLE tasks (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT,
      department_id TEXT, assigned_agent_id TEXT, status TEXT DEFAULT 'inbox',
      task_type TEXT DEFAULT 'general', workflow_pack_key TEXT DEFAULT 'development',
      source TEXT, source_platform TEXT, source_event_id TEXT, source_url TEXT,
      created_at INTEGER DEFAULT (unixepoch()*1000), updated_at INTEGER DEFAULT (unixepoch()*1000)
    );
    CREATE TABLE connector_inbound_events (
      id TEXT NOT NULL, platform TEXT NOT NULL, type TEXT NOT NULL,
      author TEXT NOT NULL, content TEXT NOT NULL, url TEXT,
      task_id TEXT, metadata_json TEXT,
      received_at INTEGER DEFAULT (unixepoch()*1000),
      PRIMARY KEY (platform, id)
    );
    INSERT INTO departments VALUES ('mkt', 'Marketing & Growth', 'marketing');
    INSERT INTO agents VALUES ('buzz_1', 'Buzz', 'mkt');
    INSERT INTO agents VALUES ('scout_1', 'Scout', 'mkt');
  `)
  return db
}

describe('InboundRouter', () => {
  let db: DatabaseSync
  let broadcast: ReturnType<typeof vi.fn>
  let router: ReturnType<typeof createInboundRouter>

  beforeEach(() => {
    db = makeTestDb()
    broadcast = vi.fn()
    router = createInboundRouter({
      db,
      broadcast,
      getMarketingDeptId: () => 'mkt',
      getScoutAgentId: () => 'scout_1',
      getBuzzAgentId: () => 'buzz_1',
      onSheetsLog: vi.fn(),
    })
  })

  const baseEvent: InboundEvent = {
    id: 'evt_001', platform: 'x', type: 'dm',
    author: 'testuser', content: 'Hello LawUnbox',
    metadata: {}, receivedAt: new Date(),
  }

  it('creates a task in the DB for a new event', async () => {
    await router.route(baseEvent)

    const task = db.prepare('SELECT * FROM tasks WHERE source_event_id = ?').get('evt_001') as Record<string, unknown> | undefined
    expect(task).toBeDefined()
    expect(task!.title).toContain('[X]')
    expect(task!.source).toBe('connector')
    expect(task!.source_platform).toBe('x')
  })

  it('persists the event in connector_inbound_events', async () => {
    await router.route(baseEvent)
    const evt = db.prepare('SELECT * FROM connector_inbound_events WHERE id = ? AND platform = ?').get('evt_001', 'x')
    expect(evt).toBeDefined()
  })

  it('deduplicates: same event ID routed twice creates only one task', async () => {
    await router.route(baseEvent)
    await router.route(baseEvent)

    const tasks = db.prepare('SELECT * FROM tasks WHERE source_event_id = ?').all('evt_001')
    expect(tasks).toHaveLength(1)
  })

  it('assigns DM to Scout agent', async () => {
    await router.route({ ...baseEvent, type: 'dm' })
    const task = db.prepare('SELECT * FROM tasks WHERE source_event_id = ?').get('evt_001') as Record<string, unknown>
    expect(task.assigned_agent_id).toBe('scout_1')
  })

  it('assigns keyword_match to Scout agent', async () => {
    await router.route({ ...baseEvent, id: 'evt_002', type: 'keyword_match' })
    const task = db.prepare('SELECT * FROM tasks WHERE source_event_id = ?').get('evt_002') as Record<string, unknown>
    expect(task.assigned_agent_id).toBe('scout_1')
  })

  it('broadcasts task_update and connector_event', async () => {
    await router.route(baseEvent)
    expect(broadcast).toHaveBeenCalledWith('task_update', expect.any(Object))
    expect(broadcast).toHaveBeenCalledWith('connector_event', expect.objectContaining({ event: baseEvent }))
  })
})
```

- [ ] **Step 2: Run to verify it fails**

```bash
npx vitest run server/connectors/inbound-router.test.ts
```

- [ ] **Step 3: Create inbound-router.ts**

```typescript
// server/connectors/inbound-router.ts
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { InboundEvent } from './types.js'

export interface InboundRouterDeps {
  db: DatabaseSync
  broadcast: (type: string, payload: unknown) => void
  getMarketingDeptId: () => string | null
  getScoutAgentId: () => string | null
  getBuzzAgentId: () => string | null
  onSheetsLog: (event: InboundEvent, taskId: string) => void
}

export function createInboundRouter(deps: InboundRouterDeps) {
  function isDuplicate(event: InboundEvent): boolean {
    return !!deps.db
      .prepare('SELECT 1 FROM connector_inbound_events WHERE platform = ? AND id = ?')
      .get(event.platform, event.id)
  }

  function resolveAgent(eventType: InboundEvent['type']): string | null {
    switch (eventType) {
      case 'dm':
      case 'reply':
      case 'mention':
      case 'keyword_match':
        return deps.getScoutAgentId()
      default:
        return deps.getBuzzAgentId()
    }
  }

  async function route(event: InboundEvent): Promise<void> {
    if (isDuplicate(event)) return

    const nowMs = Date.now()

    // Persist raw event
    deps.db.prepare(`
      INSERT OR IGNORE INTO connector_inbound_events
        (id, platform, type, author, content, url, metadata_json, received_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      event.id, event.platform, event.type, event.author,
      event.content, event.url ?? null,
      JSON.stringify(event.metadata),
      event.receivedAt.getTime(),
    )

    const deptId = deps.getMarketingDeptId()
    const agentId = resolveAgent(event.type)
    const taskId = randomUUID()
    const platformLabel = event.platform.toUpperCase()

    deps.db.prepare(`
      INSERT INTO tasks
        (id, title, description, department_id, assigned_agent_id, status, task_type,
         workflow_pack_key, source, source_platform, source_event_id, source_url,
         created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'inbox', 'general', 'development', 'connector', ?, ?, ?, ?, ?)
    `).run(
      taskId,
      `[${platformLabel}] ${event.type} from @${event.author}`,
      event.content,
      deptId,
      agentId,
      event.platform,
      event.id,
      event.url ?? null,
      nowMs,
      nowMs,
    )

    // Link event to task
    deps.db.prepare('UPDATE connector_inbound_events SET task_id = ? WHERE platform = ? AND id = ?')
      .run(taskId, event.platform, event.id)

    const task = deps.db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId)

    deps.broadcast('task_update', task)
    deps.broadcast('connector_event', { event, taskId })

    // Optionally log to sheets (fire and forget)
    try { deps.onSheetsLog(event, taskId) } catch { /* sheets not critical */ }
  }

  return { route }
}
```

- [ ] **Step 4: Run tests**

```bash
npx vitest run server/connectors/inbound-router.test.ts
```

Expected: PASS (6 tests)

- [ ] **Step 5: Commit**

```bash
git add server/connectors/inbound-router.ts server/connectors/inbound-router.test.ts
git commit -m "feat(connectors): add InboundRouter — platform events to tasks with dedup and auto-assign"
```

---

## Task 20: ApprovalFlow

**Files:**
- Create: `server/connectors/approval-flow.ts`
- Create: `server/connectors/approval-flow.test.ts`

- [ ] **Step 1: Write failing test**

```typescript
// server/connectors/approval-flow.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { createApprovalFlow } from './approval-flow.js'
import type { ConnectorPlatform } from './types.js'

function makeTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE tasks (
      id TEXT PRIMARY KEY, title TEXT, description TEXT, status TEXT DEFAULT 'inbox',
      result TEXT, completed_at INTEGER,
      created_at INTEGER DEFAULT (unixepoch()*1000), updated_at INTEGER DEFAULT (unixepoch()*1000)
    );
    CREATE TABLE connector_drafts (
      id TEXT PRIMARY KEY, task_id TEXT, agent_id TEXT, platform TEXT NOT NULL,
      content TEXT NOT NULL, media_urls_json TEXT DEFAULT '[]', reply_to_id TEXT,
      scheduled_at INTEGER, status TEXT NOT NULL DEFAULT 'pending_approval',
      discord_message_id TEXT, platform_post_id TEXT, platform_post_url TEXT,
      published_at INTEGER, rejection_reason TEXT,
      created_at INTEGER DEFAULT (unixepoch()*1000), updated_at INTEGER DEFAULT (unixepoch()*1000)
    );
    CREATE TABLE connector_publish_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT, draft_id TEXT NOT NULL,
      platform TEXT NOT NULL, scheduled_after INTEGER NOT NULL,
      created_at INTEGER DEFAULT (unixepoch()*1000)
    );
    INSERT INTO tasks VALUES ('task_1', 'Test task', 'desc', 'in_progress', null, null, unixepoch()*1000, unixepoch()*1000);
  `)
  return db
}

describe('ApprovalFlow', () => {
  let db: DatabaseSync
  let broadcast: ReturnType<typeof vi.fn>
  let mockPublish: ReturnType<typeof vi.fn>
  let mockDiscordNotify: ReturnType<typeof vi.fn>
  let flow: ReturnType<typeof createApprovalFlow>

  beforeEach(() => {
    db = makeTestDb()
    broadcast = vi.fn()
    mockPublish = vi.fn().mockResolvedValue({
      platformPostId: 'post_123',
      platformPostUrl: 'https://twitter.com/i/tweet/post_123',
      publishedAt: new Date(),
      metadata: {},
    })
    mockDiscordNotify = vi.fn().mockResolvedValue('discord_msg_001')
    flow = createApprovalFlow({
      db,
      broadcast,
      sendDiscordApprovalNotification: mockDiscordNotify,
      publishViaConnector: mockPublish,
      onSheetsLog: vi.fn(),
    })
  })

  it('createDraft inserts DB row with pending_approval status', async () => {
    const draft = await flow.createDraft({
      platform: 'x' as ConnectorPlatform,
      content: 'Test tweet',
      taskId: 'task_1',
      agentId: 'agent_1',
      metadata: {},
    })

    const row = db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(draft.id) as Record<string, unknown>
    expect(row).toBeDefined()
    expect(row.status).toBe('pending_approval')
    expect(row.content).toBe('Test tweet')
  })

  it('createDraft broadcasts draft_created and sends Discord notification', async () => {
    await flow.createDraft({ platform: 'x', content: 'Hi', taskId: 'task_1', agentId: 'a1', metadata: {} })
    expect(broadcast).toHaveBeenCalledWith('draft_created', expect.any(Object))
    expect(mockDiscordNotify).toHaveBeenCalledOnce()
  })

  it('approve triggers publish and marks draft published', async () => {
    const draft = await flow.createDraft({ platform: 'x', content: 'Hi', taskId: 'task_1', agentId: 'a1', metadata: {} })
    await flow.approve(draft.id)

    const row = db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(draft.id) as Record<string, unknown>
    expect(row.status).toBe('published')
    expect(row.platform_post_id).toBe('post_123')
    expect(mockPublish).toHaveBeenCalledOnce()
  })

  it('concurrent approvals: second approve is a no-op', async () => {
    const draft = await flow.createDraft({ platform: 'x', content: 'Hi', taskId: 'task_1', agentId: 'a1', metadata: {} })
    await Promise.all([flow.approve(draft.id), flow.approve(draft.id)])
    expect(mockPublish).toHaveBeenCalledTimes(1) // publish called only once
  })

  it('reject sets status to rejected with reason', async () => {
    const draft = await flow.createDraft({ platform: 'x', content: 'Hi', taskId: 'task_1', agentId: 'a1', metadata: {} })
    await flow.reject(draft.id, 'Off-brand')

    const row = db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(draft.id) as Record<string, unknown>
    expect(row.status).toBe('rejected')
    expect(row.rejection_reason).toBe('Off-brand')
    expect(broadcast).toHaveBeenCalledWith('draft_rejected', expect.objectContaining({ draftId: draft.id }))
  })

  it('broadcasts draft_failed when publish throws', async () => {
    mockPublish.mockRejectedValue(Object.assign(new Error('API error'), { statusCode: 500 }))
    const draft = await flow.createDraft({ platform: 'x', content: 'Hi', taskId: 'task_1', agentId: 'a1', metadata: {} })
    await flow.approve(draft.id)

    const row = db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(draft.id) as Record<string, unknown>
    expect(row.status).toBe('failed')
    expect(broadcast).toHaveBeenCalledWith('draft_failed', expect.objectContaining({ draftId: draft.id }))
  })
})
```

- [ ] **Step 2: Run to verify it fails**

```bash
npx vitest run server/connectors/approval-flow.test.ts
```

- [ ] **Step 3: Create approval-flow.ts**

```typescript
// server/connectors/approval-flow.ts
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { ConnectorPlatform, ContentDraft, PublishResult } from './types.js'
import { withRetry } from './retry.js'

export interface ApprovalFlowDeps {
  db: DatabaseSync
  broadcast: (type: string, payload: unknown) => void
  sendDiscordApprovalNotification: (draft: StoredDraftInput) => Promise<string | null>
  publishViaConnector: (platform: ConnectorPlatform, draft: ContentDraft) => Promise<PublishResult>
  onSheetsLog: (draft: StoredDraftInput, result: PublishResult) => void
}

export interface StoredDraftInput {
  platform: ConnectorPlatform
  content: string
  taskId: string
  agentId: string
  replyTo?: string
  scheduledAt?: Date
  mediaUrls?: string[]
  metadata: Record<string, unknown>
}

interface StoredDraftRow {
  id: string
  task_id: string | null
  agent_id: string | null
  platform: string
  content: string
  status: string
  discord_message_id: string | null
  scheduled_at: number | null
  rejection_reason: string | null
  platform_post_id: string | null
  platform_post_url: string | null
}

export function createApprovalFlow(deps: ApprovalFlowDeps) {
  async function createDraft(input: StoredDraftInput): Promise<{ id: string } & StoredDraftInput> {
    const id = randomUUID()
    const nowMs = Date.now()
    deps.db.prepare(`
      INSERT INTO connector_drafts
        (id, task_id, agent_id, platform, content, media_urls_json, reply_to_id, scheduled_at, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_approval', ?, ?)
    `).run(
      id, input.taskId, input.agentId, input.platform, input.content,
      JSON.stringify(input.mediaUrls ?? []),
      input.replyTo ?? null,
      input.scheduledAt ? input.scheduledAt.getTime() : null,
      nowMs, nowMs,
    )

    const draft = { id, ...input }
    deps.broadcast('draft_created', { draft })

    // Discord notification (non-blocking)
    void deps.sendDiscordApprovalNotification(draft).then(msgId => {
      if (msgId) {
        deps.db.prepare('UPDATE connector_drafts SET discord_message_id = ? WHERE id = ?').run(msgId, id)
      }
    }).catch(err => console.error('[ApprovalFlow] Discord notify failed:', err))

    return draft
  }

  async function approve(draftId: string): Promise<void> {
    // Atomic update — prevents double-publish on concurrent approve calls
    const nowMs = Date.now()
    const result = deps.db.prepare(`
      UPDATE connector_drafts
      SET status = 'approved', updated_at = ?
      WHERE id = ? AND status = 'pending_approval'
    `).run(nowMs, draftId)

    if ((result as { changes: number }).changes === 0) return // already actioned — no-op

    const row = deps.db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(draftId) as StoredDraftRow
    if (!row) return

    // Scheduled publish?
    if (row.scheduled_at && row.scheduled_at > Date.now()) {
      deps.db.prepare('INSERT INTO connector_publish_queue (draft_id, platform, scheduled_after) VALUES (?, ?, ?)').run(
        draftId, row.platform, row.scheduled_at
      )
      return
    }

    await publish(row)
  }

  async function publish(row: StoredDraftRow): Promise<void> {
    const draft: ContentDraft = {
      id: row.id,
      platform: row.platform as ConnectorPlatform,
      agentId: row.agent_id ?? '',
      taskId: row.task_id ?? '',
      content: row.content,
      metadata: {},
      replyTo: undefined,
    }

    let result: PublishResult
    try {
      result = await withRetry(
        () => deps.publishViaConnector(draft.platform, draft),
        { maxAttempts: 3, backoffMs: 2000, backoffMultiplier: 2 }
      )
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      deps.db.prepare(`UPDATE connector_drafts SET status = 'failed', updated_at = ? WHERE id = ?`).run(Date.now(), row.id)
      deps.broadcast('draft_failed', { draftId: row.id, platform: row.platform, errorMessage: msg })
      return
    }

    const nowMs = Date.now()
    deps.db.prepare(`
      UPDATE connector_drafts
      SET status = 'published', platform_post_id = ?, platform_post_url = ?, published_at = ?, updated_at = ?
      WHERE id = ?
    `).run(result.platformPostId, result.platformPostUrl, nowMs, nowMs, row.id)

    if (row.task_id) {
      deps.db.prepare(`UPDATE tasks SET status = 'done', result = ?, completed_at = ?, updated_at = ? WHERE id = ?`)
        .run(`Published: ${result.platformPostUrl}`, nowMs, nowMs, row.task_id)
    }

    const updatedDraft = deps.db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(row.id)
    const updatedTask = row.task_id ? deps.db.prepare('SELECT * FROM tasks WHERE id = ?').get(row.task_id) : null

    deps.broadcast('draft_published', { draft: updatedDraft, result })
    if (updatedTask) deps.broadcast('task_update', updatedTask)

    try { deps.onSheetsLog({ ...draft, metadata: {} }, result) } catch { /* sheets not critical */ }
  }

  async function reject(draftId: string, reason: string): Promise<void> {
    const row = deps.db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(draftId) as StoredDraftRow | undefined
    if (!row || row.status !== 'pending_approval') return
    const nowMs = Date.now()
    deps.db.prepare(`UPDATE connector_drafts SET status = 'rejected', rejection_reason = ?, updated_at = ? WHERE id = ?`)
      .run(reason, nowMs, draftId)
    deps.broadcast('draft_rejected', { draftId, reason })
  }

  async function processPublishQueue(): Promise<void> {
    const due = deps.db.prepare(`
      SELECT q.id as queue_id, q.draft_id, d.*
      FROM connector_publish_queue q
      JOIN connector_drafts d ON d.id = q.draft_id
      WHERE q.scheduled_after <= ?
      ORDER BY q.created_at ASC
    `).all(Date.now()) as Array<StoredDraftRow & { queue_id: number }>

    for (const item of due) {
      await publish(item)
      deps.db.prepare('DELETE FROM connector_publish_queue WHERE id = ?').run(item.queue_id)
    }
  }

  return { createDraft, approve, reject, processPublishQueue }
}
```

- [ ] **Step 4: Run tests**

```bash
npx vitest run server/connectors/approval-flow.test.ts
```

Expected: PASS (6 tests)

- [ ] **Step 5: Commit**

```bash
git add server/connectors/approval-flow.ts server/connectors/approval-flow.test.ts
git commit -m "feat(connectors): add ApprovalFlow — draft lifecycle with atomic approve, concurrent-safe"
```

---

## Task 21: Lens Weekly Cron + Publish Queue in Lifecycle

**Files:**
- Create: `server/connectors/lens-cron.ts`
- Modify: `server/modules/lifecycle.ts`

- [ ] **Step 1: Create lens-cron.ts**

```typescript
// server/connectors/lens-cron.ts
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'

const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000

export interface LensCronDeps {
  db: DatabaseSync
  broadcast: (type: string, payload: unknown) => void
  getMarketingDeptId: () => string | null
  getLensAgentId: () => string | null
}

export function startLensCron(deps: LensCronDeps): void {
  const run = () => {
    const deptId = deps.getMarketingDeptId()
    const lensId = deps.getLensAgentId()
    if (!deptId || !lensId) return

    const weekOf = new Date().toISOString().slice(0, 10)
    const taskId = randomUUID()
    const nowMs = Date.now()

    deps.db.prepare(`
      INSERT INTO tasks
        (id, title, description, department_id, assigned_agent_id, status, task_type,
         workflow_pack_key, source, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'inbox', 'general', 'development', 'connector', ?, ?)
    `).run(
      taskId,
      `Weekly Analytics Report — week of ${weekOf}`,
      [
        'Generate weekly performance summary for LawUnbox social media.',
        'Steps:',
        '1. read_sheet("X Posts") — aggregate likes, retweets, impressions for last 7 days',
        '2. read_sheet("Reddit Posts") — aggregate upvotes, comments for last 7 days',
        '3. read_sheet("Inbound Events") — count DMs, mentions, keyword hits by platform',
        '4. write_sheet("Analytics") — append aggregated rows with period=weekly',
        '5. write_sheet("Dashboard") — update summary metrics section',
      ].join('\n'),
      deptId,
      lensId,
      nowMs,
      nowMs,
    )

    const task = deps.db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId)
    deps.broadcast('task_update', task)
    deps.broadcast('calendar_task_created', { taskId, calendarRowId: null })
  }

  run() // Run immediately on first boot
  setInterval(run, MS_PER_WEEK)
}
```

- [ ] **Step 2: Add lens cron + publish queue processor to lifecycle.ts**

In `server/modules/lifecycle.ts`, after the calendar cron start, add:

```typescript
  // Lens weekly analytics cron
  const lensAgent = ctx.db.prepare("SELECT id FROM agents WHERE name = 'Lens'").get() as { id: string } | undefined
  startLensCron({
    db: ctx.db,
    broadcast: broadcastFn,  // use the same broadcast reference
    getMarketingDeptId: () => mktDept?.id ?? null,
    getLensAgentId: () => lensAgent?.id ?? null,
  })

  // Publish queue processor — runs immediately and every hour
  const approvalFlowInstance = createApprovalFlow({ ... }) // see Task 22 for full wiring
  approvalFlowInstance.processPublishQueue()
  setInterval(() => void approvalFlowInstance.processPublishQueue(), 60 * 60 * 1000)
```

> **Note:** The full wiring of `createApprovalFlow` (with `publishViaConnector` callback) is done in Task 22 (API routes) where the broadcast function is available. For now, add the import and stub — refine during route wiring.

- [ ] **Step 3: Add imports to lifecycle.ts**

```typescript
import { startLensCron } from '../connectors/lens-cron.js'
```

- [ ] **Step 4: Commit**

```bash
git add server/connectors/lens-cron.ts server/modules/lifecycle.ts
git commit -m "feat(connectors): add Lens weekly analytics cron and publish queue processor"
```

---

## Task 22: Discord Approval Integration

**Files:**
- Modify: `server/messenger/discord-receiver.ts`

- [ ] **Step 1: Read discord-receiver.ts to find where reactions are handled**

```bash
grep -n "reaction\|REACTION\|react" server/messenger/discord-receiver.ts | head -20
```

If reactions are not yet handled, find where message events are processed (the main polling loop).

- [ ] **Step 2: Add reaction-based draft approval**

In `server/messenger/discord-receiver.ts`, find the message processing section and add a reaction handler. The Discord API provides `GET /channels/{channel_id}/messages/{message_id}/reactions/{emoji}/@me` for checking reactions.

Add a function to check pending drafts for Discord approval:

```typescript
// Add near the top of discord-receiver.ts, in the polling loop or as a separate interval

async function checkDraftReactions(
  db: DatabaseSync,
  fetchImpl: typeof fetch,
  botToken: string,
  onApprove: (draftId: string) => Promise<void>,
  onReject: (draftId: string, reason: string) => Promise<void>,
): Promise<void> {
  // Get all pending drafts that have a discord_message_id
  const pendingDrafts = db.prepare(`
    SELECT id, platform, content, discord_message_id
    FROM connector_drafts
    WHERE status = 'pending_approval' AND discord_message_id IS NOT NULL
  `).all() as Array<{ id: string; platform: string; content: string; discord_message_id: string }>

  for (const draft of pendingDrafts) {
    try {
      // Check for ✅ approve reaction
      const approveRes = await fetchImpl(
        `https://discord.com/api/v10/channels/@me/messages/${draft.discord_message_id}/reactions/%E2%9C%85/@me`,
        { headers: { Authorization: `Bot ${botToken}` } }
      )
      if (approveRes.ok) {
        await onApprove(draft.id)
        continue
      }

      // Check for ❌ reject reaction
      const rejectRes = await fetchImpl(
        `https://discord.com/api/v10/channels/@me/messages/${draft.discord_message_id}/reactions/%E2%9D%8C/@me`,
        { headers: { Authorization: `Bot ${botToken}` } }
      )
      if (rejectRes.ok) {
        await onReject(draft.id, 'Rejected via Discord')
      }
    } catch {
      // Non-critical: skip this draft
    }
  }
}
```

> **Note:** The exact integration point depends on how `discord-receiver.ts` is structured. Read the file carefully. The key pattern is: the Discord receiver polling loop already runs every 2-6 seconds — add draft reaction checking to that loop. The `onApprove` and `onReject` callbacks call `approvalFlow.approve()` and `approvalFlow.reject()` respectively.

- [ ] **Step 3: Wire the approval flow instance**

The `approvalFlow` instance needs to be accessible from `discord-receiver.ts`. The cleanest approach given the existing architecture:

1. Export `checkDraftReactions` from `discord-receiver.ts`
2. In `startLifecycle`, after creating `approvalFlow`, call `setDraftApprovalCallbacks(approvalFlow.approve, approvalFlow.reject)` on the discord receiver

This avoids circular imports. Check the existing receiver pattern for how callbacks are injected.

- [ ] **Step 4: Commit**

```bash
git add server/messenger/discord-receiver.ts
git commit -m "feat(connectors): add Discord reaction-based draft approval/rejection"
```

---

## Phase 2 Final Verification

- [ ] **Run all Phase 2 tests**

```bash
npx vitest run server/connectors/
```

Expected output:
```
✓ server/connectors/types.test.ts (4 tests)
✓ server/connectors/retry.test.ts (7 tests)
✓ server/connectors/registry.test.ts (5 tests)
✓ server/connectors/credential-store.test.ts (7 tests)
✓ server/connectors/x/x-publisher.test.ts (4 tests)
✓ server/connectors/x/x-listener.test.ts (4 tests)
✓ server/connectors/reddit/reddit-publisher.test.ts (2 tests)
✓ server/connectors/reddit/reddit-listener.test.ts (2 tests)
✓ server/connectors/inbound-router.test.ts (6 tests)
✓ server/connectors/approval-flow.test.ts (6 tests)
✓ server/connectors/google-sheets/sheets-reader.test.ts (3 tests)
✓ server/connectors/google-sheets/sheets-writer.test.ts (3 tests)

Test Files  12 passed
Tests       53 passed
```

- [ ] **Final Phase 2 commit**

```bash
git add -A
git commit -m "feat(connectors): Phase 2 complete — X/Reddit connectors, InboundRouter, ApprovalFlow, Lens cron, Discord approval"
```
