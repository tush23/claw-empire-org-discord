# Social Media & Google Sheets Connectors — Design Spec

**Date:** 2026-03-25
**Project:** Claw-Empire
**Feature:** Connector-as-Module integration for X, Reddit, Google Sheets (Phase 1); Instagram, LinkedIn, Threads (Phase 2)
**Status:** Approved

---

## Table of Contents

1. [Overview & Goals](#1-overview--goals)
2. [System Architecture](#2-system-architecture)
3. [IConnector Interface & Registry](#3-iconnector-interface--registry)
4. [Authentication Flows](#4-authentication-flows)
5. [Inbound Event Flow](#5-inbound-event-flow)
6. [Outbound Publishing & Approval Flow](#6-outbound-publishing--approval-flow)
7. [Google Sheets Integration — LawUnbox Workbook](#7-google-sheets-integration--lawunbox-workbook)
8. [Marketing & Growth Department](#8-marketing--growth-department)
9. [API Routes & WebSocket Events](#9-api-routes--websocket-events)
10. [Error Handling, Rate Limiting & Retry](#10-error-handling-rate-limiting--retry)
11. [Testing Strategy](#11-testing-strategy)
12. [Database Schema](#12-database-schema)
13. [Phase 2 Readiness](#13-phase-2-readiness)

---

## 1. Overview & Goals

### What We Are Building

A **Connector-as-Module** system that allows Claw-Empire AI agents to perform complete, bi-directional actions on social media platforms and Google Sheets — from receiving inbound DMs and mentions, to drafting content, seeking CEO approval, publishing posts, and logging everything to a master LawUnbox marketing workbook.

### Core Goals

- Agents can **publish content** to X (Twitter), Reddit, and Google Sheets on behalf of LawUnbox
- Platforms can **trigger agent tasks** via inbound DMs, mentions, and keyword monitoring (each toggle individually)
- Every post goes through a **CEO approval flow** — approvable in Claw-Empire UI or via Discord reaction
- All activity is **logged to a master Google Sheet** workbook (LawUnbox Social Media & Growth Tracker)
- A new **Marketing & Growth department** with dedicated agents (Buzz, Scout, Lens) handles all connector tasks
- The architecture is **Phase 2 ready** — adding Instagram, LinkedIn, Threads requires only implementing one interface

### Phase Scope

| Phase | Platforms |
|---|---|
| Phase 1 | X (Twitter), Reddit, Google Sheets |
| Phase 2 | Instagram, LinkedIn, Threads |

### Design Principle

Every platform is a **self-contained module** implementing a single `IConnector` interface. Nothing in the system calls platform APIs directly — always through the interface. The `ConnectorRegistry` is the single point of truth for which connectors are active.

---

## 2. System Architecture

### Directory Structure

```
claw-empire/
├── server/
│   ├── connectors/                        ← NEW: top-level connector system
│   │   ├── registry.ts                    ← ConnectorRegistry singleton
│   │   ├── types.ts                       ← IConnector interface + all shared types
│   │   ├── credential-store.ts            ← Encrypted credential storage (SQLite)
│   │   ├── approval-flow.ts               ← Draft → Approve → Publish lifecycle
│   │   ├── inbound-router.ts              ← Routes inbound platform events → Tasks
│   │   ├── retry.ts                       ← Shared retry wrapper with backoff
│   │   ├── x/
│   │   │   ├── x-connector.ts             ← IConnector implementation for X
│   │   │   ├── x-auth.ts                  ← OAuth 2.0 PKCE flow
│   │   │   ├── x-publisher.ts             ← Post tweet, thread, reply, retweet
│   │   │   ├── x-listener.ts             ← Poll DMs, mentions, keyword search
│   │   │   └── x-types.ts                 ← X-specific types
│   │   ├── reddit/
│   │   │   ├── reddit-connector.ts        ← IConnector implementation for Reddit
│   │   │   ├── reddit-auth.ts             ← OAuth 2.0 (confidential client)
│   │   │   ├── reddit-publisher.ts        ← Submit post, comment, reply
│   │   │   ├── reddit-listener.ts         ← Poll subreddits, mentions, DMs
│   │   │   └── reddit-types.ts
│   │   ├── google-sheets/
│   │   │   ├── sheets-connector.ts        ← IConnector implementation for Sheets
│   │   │   ├── sheets-auth.ts             ← Google OAuth 2.0 / service account
│   │   │   ├── sheets-reader.ts           ← Read rows, ranges, named tabs
│   │   │   ├── sheets-writer.ts           ← Append, update, batch write (debounced)
│   │   │   └── sheets-types.ts
│   │   └── [phase-2]/                     ← instagram/, linkedin/, threads/ (future)
│   ├── modules/
│   │   └── routes/
│   │       └── connectors.ts              ← NEW: all /api/connectors/* routes
│   └── db/
│       └── migrations/
│           └── 004-connectors.sql         ← NEW: all connector DB tables
├── src/
│   └── components/
│       ├── ConnectorsPanel.tsx            ← New top-level settings panel
│       ├── ConnectorCard.tsx              ← Per-platform auth + toggle card
│       ├── DraftApprovalQueue.tsx         ← Review / approve / reject agent drafts
│       └── ConnectorMonitor.tsx          ← Live inbound event feed
```

### End-to-End Data Flow

```
INBOUND FLOW:
  Platform Event (DM / Mention / Keyword match)
    → x-listener / reddit-listener (polling loop, cursor-based)
    → inbound-router.ts (dedup check → persist event → create Task)
    → Task created in DB with dept = Marketing & Growth
    → WebSocket broadcast: task_update + connector_event
    → Frontend: new task in TaskBoard + ConnectorMonitor live feed
    → Agent auto-assigned (Scout for DMs/mentions, Buzz for content)
    → Agent processes task → creates draft via create_draft tool

OUTBOUND FLOW (with approval):
  Agent calls create_draft(platform, content, taskId)
    → connector_drafts row inserted (status = pending_approval)
    → WebSocket: draft_created → DraftApprovalQueue shows new card
    → Discord notification sent with ✅/❌ reaction prompt

  CEO approves (UI button OR Discord ✅ reaction)
    → POST /api/connectors/drafts/:id/approve
    → approval-flow.ts → connector.publish(draft)
    → x-publisher / reddit-publisher calls platform API
    → draft status = published, platform_post_id + url stored
    → Task marked done
    → Google Sheets: row appended to relevant tab + Dashboard updated
    → WebSocket: draft_published + task_update

  CEO rejects (UI button OR Discord ❌ reaction)
    → draft status = rejected, rejection_reason stored
    → Task comment added: "Draft rejected — revise and resubmit"
    → Agent creates new draft (loops back to draft creation)

GOOGLE SHEETS READ FLOW:
  Agent task starts
    → sheets-reader.getConfig() → brand voice, hashtags, banned words
    → sheets-reader.getContentCalendar() → pending scheduled content
    → Data injected as task context for the agent

CONTENT CALENDAR AUTO-TASK FLOW (cron, hourly):
  → sheets-reader reads Tab 5 (Content Calendar) where Status = 'Pending' AND Date <= now+24h
  → For each row: Task created in Claw-Empire, auto-assigned to Buzz
  → Sheet row Status updated to 'In Progress'
  → Agent drafts → approval → publish → sheet row Status = 'Published'
```

---

## 3. IConnector Interface & Registry

### Core Interface

```typescript
// server/connectors/types.ts

export type ConnectorPlatform =
  | 'x'
  | 'reddit'
  | 'google-sheets'
  | 'instagram'
  | 'linkedin'
  | 'threads'

export type ConnectorCapability =
  | 'publish'
  | 'listen_dm'
  | 'listen_mention'
  | 'listen_keyword'
  | 'read'
  | 'write'

export interface IConnector {
  readonly platform: ConnectorPlatform
  readonly capabilities: ConnectorCapability[]

  // Lifecycle
  connect(credentials: ConnectorCredentials): Promise<void>
  disconnect(): Promise<void>
  healthCheck(): Promise<ConnectorHealth>

  // Outbound publishing (platforms that support it)
  publish?(draft: ContentDraft): Promise<PublishResult>

  // Inbound listening (platforms that support it)
  startListening?(config: ListenConfig): Promise<void>
  stopListening?(): Promise<void>
  onEvent?: (handler: (event: InboundEvent) => void) => void

  // Data read/write (Google Sheets; generic for future DB connectors)
  read?(query: ReadQuery): Promise<ReadResult>
  write?(payload: WritePayload): Promise<WriteResult>
}

export interface ConnectorCredentials {
  accessToken: string
  refreshToken?: string
  expiresAt?: Date
  scopes: string[]
  accountHandle: string
  extra?: Record<string, unknown>
}

export interface ConnectorHealth {
  status: 'healthy' | 'degraded' | 'auth_expired' | 'error'
  accountHandle?: string
  lastCheckedAt: Date
  errorMessage?: string
}

export interface InboundEvent {
  id: string                             // platform's own unique ID (used for dedup)
  platform: ConnectorPlatform
  type: 'dm' | 'mention' | 'keyword_match' | 'reply'
  author: string                         // @handle or username
  content: string
  url?: string                           // link to original post/DM if applicable
  metadata: Record<string, unknown>      // platform-specific extras
  receivedAt: Date
}

export interface ContentDraft {
  id: string
  platform: ConnectorPlatform
  agentId: string
  taskId: string
  content: string
  mediaUrls?: string[]
  scheduledAt?: Date
  replyTo?: string                       // platform post ID to reply to
  metadata: Record<string, unknown>
}

export interface PublishResult {
  platformPostId: string
  platformPostUrl: string
  publishedAt: Date
  metadata: Record<string, unknown>      // likes, engagement, etc. on creation
}

export interface ListenConfig {
  enableDMs: boolean
  enableMentions: boolean
  enableKeywords: boolean
  keywords: string[]                     // e.g. ['lawunbox', 'legaltech', 'lawtech']
  subreddits?: string[]                  // reddit-specific: ['r/legaltech', 'r/lawtech']
  pollIntervalMs: number                 // default 60000 (1 min). Min: 30000
}

export interface ReadQuery {
  tabName: string
  range?: string                         // A1 notation e.g. 'A2:F100'
  filters?: Record<string, string>       // column: value filter
}

export interface ReadResult {
  rows: string[][]
  headers: string[]
  totalRows: number
}

export interface WritePayload {
  tabName: string
  rows: string[][]
  mode: 'append' | 'update'
  rangeStart?: string                    // for 'update' mode
}

export interface WriteResult {
  rowsWritten: number
  updatedRange: string
}
```

### ConnectorRegistry

```typescript
// server/connectors/registry.ts

class ConnectorRegistry {
  private connectors = new Map<ConnectorPlatform, IConnector>()

  register(connector: IConnector): void {
    this.connectors.set(connector.platform, connector)
  }

  get(platform: ConnectorPlatform): IConnector {
    const connector = this.connectors.get(platform)
    if (!connector) throw new Error(`Connector not registered: ${platform}`)
    return connector
  }

  getAll(): IConnector[] {
    return Array.from(this.connectors.values())
  }

  isConnected(platform: ConnectorPlatform): boolean {
    return this.connectors.has(platform)
  }

  unregister(platform: ConnectorPlatform): void {
    this.connectors.delete(platform)
  }

  // Called on server boot — loads saved credentials from DB and reconnects all platforms
  async bootstrap(): Promise<void> {
    const credentials = await credentialStore.loadAll()
    for (const { platform, credentials: creds } of credentials) {
      const connector = createConnector(platform)   // uses factory below
      await connector.connect(creds)
      this.register(connector)
    }
  }
}

// Factory function — maps platform string to connector instance.
// Add new platforms here when implementing Phase 2.
export function createConnector(platform: ConnectorPlatform): IConnector {
  switch (platform) {
    case 'x':             return new XConnector()
    case 'reddit':        return new RedditConnector()
    case 'google-sheets': return new SheetsConnector()
    // Phase 2:
    // case 'instagram':  return new InstagramConnector()
    // case 'linkedin':   return new LinkedInConnector()
    // case 'threads':    return new ThreadsConnector()
    default:
      throw new Error(`Unknown connector platform: ${platform}`)
  }
}

export const connectorRegistry = new ConnectorRegistry()  // singleton
```

### Credential Store

```typescript
// server/connectors/credential-store.ts
// Uses existing token-crypto.ts for AES-256 encryption — same pattern as oauth_credentials table

class CredentialStore {
  async save(platform: ConnectorPlatform, creds: ConnectorCredentials): Promise<void>
    // encrypts accessToken + refreshToken before insert/update
    // table: connector_credentials

  async load(platform: ConnectorPlatform): Promise<ConnectorCredentials | null>
    // decrypts on load

  async loadAll(): Promise<Array<{ platform: ConnectorPlatform, credentials: ConnectorCredentials }>>
    // used by bootstrap()

  async delete(platform: ConnectorPlatform): Promise<void>

  async updateTokens(platform: ConnectorPlatform, accessToken: string, refreshToken?: string, expiresAt?: Date): Promise<void>
    // called by auth modules after token refresh
}

export const credentialStore = new CredentialStore()
```

---

## 4. Authentication Flows

### X (Twitter) — OAuth 2.0 PKCE

**Required API Scopes:** `tweet.read`, `tweet.write`, `dm.read`, `dm.write`, `users.read`, `offline.access`

```
1. User clicks "Connect X" in ConnectorsPanel
2. POST /api/connectors/x/auth/start
   → server generates cryptographically random code_verifier (43-128 chars)
   → code_challenge = BASE64URL(SHA256(code_verifier))
   → state = random UUID stored in connector_oauth_states table (TTL: 10 min)
   → returns { authUrl: 'https://twitter.com/i/oauth2/authorize?...' }
3. Frontend opens popup window to authUrl
4. User authorizes on X
5. X redirects to GET /api/connectors/x/auth/callback?code=...&state=...
   → verify state against connector_oauth_states (prevent CSRF)
   → exchange code + code_verifier for access_token + refresh_token
   → credentialStore.save('x', { accessToken, refreshToken, expiresAt, scopes, accountHandle })
   → ConnectorRegistry.register(new XConnector())
   → connector.startListening(savedListenConfig)
   → WebSocket broadcast: connector_status { platform: 'x', status: 'connected', accountHandle }
   → popup closes, UI updates ConnectorCard

Token Refresh (automatic):
   → x-auth.ts checks token expiry before every API call
   → if expires within 5 min: POST https://api.twitter.com/2/oauth2/token (refresh_token grant)
   → credentialStore.updateTokens('x', newAccessToken, newRefreshToken, newExpiresAt)
   → if refresh fails (revoked/expired): broadcast connector_status { status: 'auth_expired' }
     → listener paused, UI shows "Re-connect" CTA
     → Discord alert: "⚠️ X connector auth expired — re-connect needed"
```

### Reddit — OAuth 2.0 (Confidential Client)

**Required Scopes:** `identity`, `submit`, `read`, `privatemessages`, `history`, `subscribe`

```
1. User clicks "Connect Reddit" in ConnectorsPanel
2. POST /api/connectors/reddit/auth/start
   → state = random UUID stored in connector_oauth_states
   → returns { authUrl: 'https://www.reddit.com/api/v1/authorize?...' }
3. Same popup flow as X
4. GET /api/connectors/reddit/auth/callback?code=...&state=...
   → POST https://www.reddit.com/api/v1/access_token (auth code grant)
   → credentialStore.save('reddit', { accessToken, refreshToken, scopes, accountHandle })
   → register + start listening

Token Refresh:
   → access_token expires in 1 hour
   → auto-refresh via refresh_token (permanent duration scope)
   → same failure handling as X
```

### Google Sheets — OAuth 2.0 / Service Account

**Two supported auth modes:**

**Mode A — Personal OAuth (for individual use):**
```
Same popup flow. Scopes: https://www.googleapis.com/auth/spreadsheets
```

**Mode B — Service Account (recommended for LawUnbox org workbook):**
```
1. User creates service account in Google Cloud Console
2. Grants service account Editor access to the LawUnbox workbook
3. Downloads JSON key file
4. In ConnectorsPanel: pastes JSON contents into text area
   → POST /api/connectors/google-sheets/auth/service-account { serviceAccountJson }
   → server validates JSON structure (has private_key, client_email)
   → encrypts and stores in credential-store
   → sheets-auth.ts uses google.auth.GoogleAuth with keyFile loaded from stored JSON
   → no token expiry concerns (JWT signed per-request by googleapis SDK)
5. User pastes workbook URL or ID
   → POST /api/connectors/google-sheets/workbook { url }
   → server extracts spreadsheetId from URL
   → validates access by reading Sheet 1 row 1
   → stores spreadsheetId in connector_settings table
```

### ConnectorsPanel — Frontend

```
src/components/ConnectorsPanel.tsx
  ├── Section: "Social Media Connectors"
  │   ├── ConnectorCard (X / Twitter)
  │   │   ├── Platform logo + name
  │   │   ├── Status badge: Connected ✅ | Disconnected ⭕ | Auth Expired ⚠️ | Error ❌
  │   │   ├── Connected account: @handle (when connected)
  │   │   ├── [Connect] / [Disconnect] button
  │   │   ├── Listen Settings (collapsible, only when connected):
  │   │   │   ├── Toggle: Enable DMs
  │   │   │   ├── Toggle: Enable Mentions
  │   │   │   ├── Toggle: Enable Keyword Monitoring
  │   │   │   │   └── Keyword chips input (add/remove keywords)
  │   │   │   └── Poll interval: 30s / 1m / 5m / 15m (radio buttons)
  │   │   └── [Test Connection] button → shows account info + rate limit status
  │   │
  │   └── ConnectorCard (Reddit)
  │       ├── Same auth pattern as X
  │       ├── Listen Settings:
  │       │   ├── Toggle: Enable DMs
  │       │   ├── Toggle: Enable Mentions
  │       │   ├── Toggle: Enable Keyword Monitoring + keyword chips
  │       │   ├── Toggle: Enable Subreddit Monitoring
  │       │   │   └── Subreddit list input (e.g. r/legaltech, r/lawtech)
  │       │   └── Poll interval selector
  │       └── [Test Connection] button
  │
  └── Section: "Data Connectors"
      └── ConnectorCard (Google Sheets)
          ├── Auth mode selector: Personal Google Account | Service Account
          ├── [Connect with Google] OR [Upload Service Account JSON] (based on mode)
          ├── Workbook URL/ID input field
          ├── [Verify & Connect] button
          ├── When connected: list of detected tabs with row counts
          └── [Test Connection] button
```

---

## 5. Inbound Event Flow

### Listener Architecture

Each listener runs as a **polling loop within the main Node.js server process** — same pattern as existing Discord debounce timers in `server/messenger/`. Listeners start on server boot (via `ConnectorRegistry.bootstrap()`) and restart on reconnect.

```typescript
// server/connectors/x/x-listener.ts

export class XListener {
  private pollTimer: NodeJS.Timeout | null = null
  private eventHandler: ((event: InboundEvent) => void) | null = null

  onEvent(handler: (event: InboundEvent) => void): void {
    this.eventHandler = handler
  }

  async start(config: ListenConfig): Promise<void> {
    await this.loadCursorState()
    this.pollTimer = setInterval(async () => {
      try {
        if (config.enableDMs)       await this.pollDMs()
        if (config.enableMentions)  await this.pollMentions()
        if (config.enableKeywords && config.keywords.length > 0)
                                    await this.pollKeywords(config.keywords)
      } catch (error) {
        await this.handlePollError(error)
      }
    }, config.pollIntervalMs)
  }

  async stop(): Promise<void> {
    if (this.pollTimer) {
      clearInterval(this.pollTimer)
      this.pollTimer = null
    }
  }

  private async pollDMs(): Promise<void> {
    // GET https://api.twitter.com/2/dm_conversations?dm_event.fields=text,sender_id,created_at
    // cursor: since_id stored in connector_listener_state (platform='x', event_type='dm')
    // for each new DM: emit InboundEvent { type: 'dm', author, content, id }
    // update connector_listener_state.last_seen_id
  }

  private async pollMentions(): Promise<void> {
    // GET https://api.twitter.com/2/users/:userId/mentions?since_id=...
    // emit InboundEvent { type: 'mention' }
  }

  private async pollKeywords(keywords: string[]): Promise<void> {
    // GET https://api.twitter.com/2/tweets/search/recent?query=(keyword1 OR keyword2)&since_id=...
    // emit InboundEvent { type: 'keyword_match' }
  }
}
```

```typescript
// server/connectors/reddit/reddit-listener.ts — same pattern

export class RedditListener {
  private async pollDMs(): Promise<void>
    // GET https://oauth.reddit.com/message/inbox?mark=false&limit=25
    // filter: kind='t4' (private messages), after last_seen_id

  private async pollMentions(): Promise<void>
    // GET https://oauth.reddit.com/message/mentions?limit=25

  private async pollKeywords(keywords: string[], subreddits?: string[]): Promise<void>
    // GET https://oauth.reddit.com/search?q=keyword&sort=new&limit=25
    // OR per-subreddit: GET https://oauth.reddit.com/r/{subreddit}/new
}
```

### InboundRouter

```typescript
// server/connectors/inbound-router.ts

export class InboundRouter {
  async route(event: InboundEvent): Promise<void> {
    // Step 1: Dedup — check connector_inbound_events by (platform, id)
    if (await this.isDuplicate(event.platform, event.id)) return

    // Step 2: Persist raw event to connector_inbound_events
    await db.run(`
      INSERT INTO connector_inbound_events (id, platform, type, author, content, url, metadata_json, received_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [event.id, event.platform, event.type, event.author, event.content,
        event.url, JSON.stringify(event.metadata), event.receivedAt.toISOString()])

    // Step 3: Create Task in existing tasks table
    const taskTitle = `[${event.platform.toUpperCase()}] ${event.type} from @${event.author}`
    const task = await createTask({
      title: taskTitle,
      description: event.content,
      status: 'inbox',
      source: 'connector',
      source_platform: event.platform,
      source_event_id: event.id,
      source_url: event.url ?? null,
      metadata: JSON.stringify(event.metadata),
      department_id: MARKETING_GROWTH_DEPT_ID,
    })

    // Step 4: Update event row with task_id
    await db.run(
      `UPDATE connector_inbound_events SET task_id = ? WHERE id = ? AND platform = ?`,
      [task.id, event.id, event.platform]
    )

    // Step 5: Auto-assign to appropriate Marketing agent
    const agentId = this.resolveAgent(event.type)
    await assignTask(task.id, agentId)

    // Step 6: WebSocket broadcast — reuses existing broadcast infrastructure
    wsBroadcast('task_update', { task })
    wsBroadcast('connector_event', { event, taskId: task.id })

    // Step 7: Log to Google Sheets (Inbound Events tab) if sheets connected
    if (connectorRegistry.isConnected('google-sheets')) {
      const sheets = connectorRegistry.get('google-sheets') as SheetsConnector
      await sheets.write({
        tabName: 'Inbound Events',
        rows: [[
          new Date().toISOString(), event.platform, event.type,
          `@${event.author}`, event.content.slice(0, 200),
          String(task.id), '', 'Open'
        ]],
        mode: 'append'
      })
    }
  }

  private resolveAgent(eventType: InboundEvent['type']): number {
    // DMs and replies → Scout (community manager)
    // Mentions → Scout
    // Keyword matches → Scout (triage + lead logging)
    switch (eventType) {
      case 'dm':
      case 'reply':
      case 'mention':
      case 'keyword_match':
        return SCOUT_AGENT_ID
      default:
        return BUZZ_AGENT_ID
    }
  }
}

export const inboundRouter = new InboundRouter()
```

### ConnectorMonitor (Frontend)

```
src/components/ConnectorMonitor.tsx

Live feed panel subscribed to WebSocket 'connector_event' events:

┌─────────────────────────────────────────────────────────────────┐
│ Live Inbound Events                    Filter: [All ▼] [X] [Reddit] │
├─────────────────────────────────────────────────────────────────┤
│ 🐦 X · DM · @startup_founder · "Can lawunbox help with..."      │
│    → Task #47 created · Assigned to Scout · 2 min ago           │
│                                                                  │
│ 🤖 Reddit · keyword · u/techlaw_guy · "lawunbox just launched…" │
│    → Task #48 created · Assigned to Scout · 5 min ago           │
│                                                                  │
│ 🐦 X · mention · @legaltech_news · "@lawunbox great thread on…" │
│    → Task #46 created · Assigned to Scout · 12 min ago          │
└─────────────────────────────────────────────────────────────────┘

Clicking any row → opens linked task in TaskBoard
```

---

## 6. Outbound Publishing & Approval Flow

### Full Lifecycle

```
STEP 1 — Agent Creates Draft
  Agent (Buzz or Scout) calls create_draft tool during task execution:
    create_draft({
      platform: 'x',
      content: 'Thread: Top 5 legal mistakes startups make...',
      taskId: '42',
      replyTo: null,
      scheduledAt: null
    })

  Server:
    → INSERT INTO connector_drafts (status = 'pending_approval')
    → wsBroadcast('draft_created', { draft })
    → DraftApprovalQueue shows new pending card
    → Send Discord approval notification (see format below)

STEP 2 — Discord Notification Format
  Bot posts to configured approval channel:

  ┌──────────────────────────────────────────────────────────┐
  │ 📝 New draft ready for approval                          │
  │ ──────────────────────────────────────────────────────── │
  │ Agent: Buzz (Marketing & Growth)                         │
  │ Platform: 𝕏 (Twitter)                                   │
  │ Task: #42 — Startup legal tips thread                    │
  │ ──────────────────────────────────────────────────────── │
  │ Thread: Top 5 legal mistakes startups make...            │
  │ [full content shown, truncated at 500 chars with "…"]    │
  │ ──────────────────────────────────────────────────────── │
  │ React ✅ to approve · React ❌ to reject                 │
  │ Or approve in the Claw-Empire UI → Drafts tab            │
  └──────────────────────────────────────────────────────────┘

  The Discord message ID is stored in connector_drafts.discord_message_id

STEP 3A — Approval via Claw-Empire UI
  CEO clicks [Approve] in DraftApprovalQueue
  → POST /api/connectors/drafts/:id/approve
  → approval-flow.ts: draft.status = 'approved'
  → Immediately calls connector.publish(draft) (or queues if scheduledAt set)

STEP 3B — Approval via Discord Reaction
  CEO reacts ✅ to the Discord message
  → discord-receiver.ts picks up reaction_add event
  → Looks up draft by discord_message_id
  → Calls POST /api/connectors/drafts/:id/approve internally
  → Same publish flow as Path A

STEP 4 — Rejection
  CEO clicks [Reject] in UI (with optional reason text)
  OR reacts ❌ on Discord
  → draft.status = 'rejected', rejection_reason stored
  → wsBroadcast('draft_rejected', { draft, reason })
  → Task receives comment: "Draft rejected: [reason]. Please revise and resubmit."
  → Task status returns to 'in_progress'
  → Agent revises → new create_draft call → loop back to Step 1

STEP 5 — Publish
  approval-flow.ts calls connector.publish(draft):

  X Publisher:
    POST https://api.twitter.com/2/tweets
    Body: { text: draft.content }
    If draft.replyTo: { text, reply: { in_reply_to_tweet_id } }
    Returns: { data: { id, text } }

  Reddit Publisher:
    POST https://oauth.reddit.com/api/submit
    Body: { sr: subreddit, kind: 'self', title, text: draft.content }
    Returns: { json: { data: { url, id } } }

  On success:
    → draft.status = 'published'
    → draft.platform_post_id = result.platformPostId
    → draft.platform_post_url = result.platformPostUrl
    → draft.published_at = now
    → Task.status = 'done'
    → Task completion_report includes post URL
    → wsBroadcast('draft_published', { draft, result })
    → wsBroadcast('task_update', { task })
    → Google Sheets: sheetsWriter.logPublishedPost(draft, result)
    → Google Sheets: sheetsWriter.updateDashboard()

STEP 6 — Scheduled Publishing
  If draft.scheduledAt is set:
    → draft.status = 'approved' (not published yet)
    → Server maintains a simple in-memory sorted queue (persisted in DB)
    → setTimeout set for scheduledAt - now
    → At scheduled time: connector.publish(draft)
    → Same success flow as immediate publish
```

### ApprovalFlow Module

```typescript
// server/connectors/approval-flow.ts

export class ApprovalFlow {
  async createDraft(params: Omit<ContentDraft, 'id'>): Promise<ContentDraft> {
    const draft = await db.insertDraft({ ...params, status: 'pending_approval' })
    await this.sendDiscordNotification(draft)
    wsBroadcast('draft_created', { draft })
    return draft
  }

  async approve(draftId: string): Promise<void> {
    // Use atomic UPDATE with WHERE clause to handle concurrent approvals (e.g. UI + Discord reaction
    // arriving simultaneously). SQLite serializes writes, but the check-then-update pattern is
    // still racy across two async calls. A single UPDATE that only matches status='pending_approval'
    // and checks `changes` count is the safe pattern here.
    const changes = await db.run(
      `UPDATE connector_drafts SET status = 'approved', updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'pending_approval'`,
      [draftId]
    )
    if (changes === 0) return  // already approved/rejected by concurrent path — no-op, no error

    const draft = await db.getDraft(draftId)

    if (draft.scheduledAt && draft.scheduledAt > new Date()) {
      await this.schedulePublish(draft)
    } else {
      await this.publish(draft)
    }
  }

  async reject(draftId: string, reason: string): Promise<void> {
    const draft = await db.getDraft(draftId)                      // Fix: must fetch draft before use
    if (draft.status !== 'pending_approval') throw new Error('Draft not in pending_approval state')
    await db.updateDraft(draftId, { status: 'rejected', rejection_reason: reason })
    await addTaskComment(draft.taskId, `Draft rejected: ${reason}. Please revise and resubmit.`)
    wsBroadcast('draft_rejected', { draftId, reason })
  }

  private async publish(draft: ContentDraft): Promise<void> {
    const connector = connectorRegistry.get(draft.platform)
    if (!connector.publish) throw new Error(`${draft.platform} does not support publishing`)

    const result = await withRetry(() => connector.publish!(draft), {
      maxAttempts: 3,
      backoffMs: 2000,
      backoffMultiplier: 2
    })

    await db.updateDraft(draft.id, {
      status: 'published',
      platform_post_id: result.platformPostId,
      platform_post_url: result.platformPostUrl,
      published_at: result.publishedAt
    })

    await completeTask(draft.taskId, {
      completionReport: `Published to ${draft.platform}: ${result.platformPostUrl}`
    })

    wsBroadcast('draft_published', { draft, result })
    wsBroadcast('task_update', { task: await getTask(draft.taskId) })

    if (connectorRegistry.isConnected('google-sheets')) {
      await sheetsWriter.logPublishedPost(draft, result)
      await sheetsWriter.updateDashboard()
    }
  }
}

export const approvalFlow = new ApprovalFlow()
```

### DraftApprovalQueue (Frontend)

```
src/components/DraftApprovalQueue.tsx

┌────────────────────────────────────────────────────────────────────┐
│ Drafts                    [Pending (2)] [Approved] [Published] [Rejected] │
├────────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │ 𝕏 Twitter · Buzz · Task #42                    2 min ago    │  │
│  │ ──────────────────────────────────────────────────────────── │  │
│  │ Thread: Top 5 legal mistakes startups make...                │  │
│  │ [Click to expand full content]                               │  │
│  │ ──────────────────────────────────────────────────────────── │  │
│  │ Schedule: [Post now ▼]     [Edit]  [✅ Approve] [❌ Reject]  │  │
│  └──────────────────────────────────────────────────────────────┘  │
│                                                                    │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │ Reddit · Scout · Task #48                       5 min ago    │  │
│  │ r/legaltech · "LawUnbox — making legal accessible..."        │  │
│  │ [Edit]  [✅ Approve] [❌ Reject with reason]                  │  │
│  └──────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────┘

Features:
- Inline content editing before approving
- Schedule picker (post now / pick date+time)
- Reject with reason text field
- Real-time updates via WebSocket
- Badge count on nav item for pending drafts
```

---

## 7. Google Sheets Integration — LawUnbox Workbook

### Workbook Structure: "LawUnbox Social Media & Growth Tracker"

```
Tab 1: 📊 Dashboard
  Purpose: Auto-updated summary metrics. Read-only for CEO overview.
  Columns: Metric | Value | Platform | Last Updated
  Content: Total Posts This Month, Total Inbound Events, Active Leads,
           Pending Drafts, Approval Rate %, Tasks Completed, Platform breakdown

Tab 2: 🐦 X Posts
  Purpose: Log of every post published to X.
  Columns: Date | Agent | Task ID | Content Preview (200 chars) | Tweet URL |
           Likes | Retweets | Replies | Impressions | Status
  Written by: sheetsWriter.logPublishedPost() after every X publish

Tab 3: 🤖 Reddit Posts
  Purpose: Log of every post/comment published to Reddit.
  Columns: Date | Agent | Task ID | Subreddit | Title | Post URL |
           Upvotes | Comments | Awards | Flair | Status
  Written by: sheetsWriter.logPublishedPost() after every Reddit publish

Tab 4: 📥 Inbound Events
  Purpose: Log of all received DMs, mentions, keyword hits.
  Columns: Date | Platform | Event Type | Author | Content Preview |
           Task ID | Assigned Agent | Resolution | Notes
  Written by: inboundRouter.route() for every inbound event
  Updated by: agent after task completion (Resolution column)

Tab 5: 📅 Content Calendar
  Purpose: Planned content that agents automatically pick up as tasks.
  Columns: Scheduled Date | Platform | Content Brief | Target Keywords |
           Target Subreddit/Audience | Assigned Agent | Status | Post URL | Notes
  Status values: Pending → In Progress → Drafted → Approved → Published → Failed
  READ by: sheets-reader.getContentCalendar() (hourly cron)
  WRITTEN by: cron (status updates) + agents (Post URL after publish)

Tab 6: 📈 Analytics
  Purpose: Aggregated performance metrics over time.
  Columns: Date | Platform | Metric Name | Value | Period (daily/weekly/monthly) | Notes
  Written by: Lens agent (weekly analytics report task)
  Examples: weekly_impressions_x, weekly_upvotes_reddit, inbound_dm_volume

Tab 7: 🎯 Leads & Outreach
  Purpose: Track promising contacts discovered from inbound events.
  Columns: Date Found | Platform | Handle | Discovery Context | Lead Score |
           Status | Follow-up Date | Assigned Agent | Notes | Outcome
  Written by: Scout agent when identifying valuable inbound contacts
  READ by: agents for context on existing relationships

Tab 8: ⚙️ Config
  Purpose: Brand guidelines and operational config read by all Marketing agents.
  Columns: Key | Value | Description
  Content:
    brand_voice         | Professional yet approachable. Legal expertise made accessible.
    approved_hashtags   | #legaltech #lawtech #startuplaw #lawunbox
    banned_words        | [list of words to never use]
    x_character_limit   | 280
    reddit_posting_subs | r/legaltech,r/lawtech,r/startups
    keyword_watchlist   | lawunbox,legaltech,law startup,legal automation
    approval_discord_channel | #content-approval
    monthly_post_target_x    | 30
    monthly_post_target_reddit | 20
```

### SheetsReader

```typescript
// server/connectors/google-sheets/sheets-reader.ts

export class SheetsReader {
  async getContentCalendar(): Promise<ContentCalendarRow[]> {
    // Reads Tab 5 where Status = 'Pending' AND Scheduled Date <= now + 24 hours
    // Returns structured rows for cron task creation
  }

  async getConfig(): Promise<Record<string, string>> {
    // Reads Tab 8 as key-value map
    // Returns: { brand_voice, approved_hashtags, banned_words, ... }
    // Injected into every Marketing agent's task context
  }

  async getLeads(status?: string): Promise<LeadRow[]> {
    // Reads Tab 7 optionally filtered by status
  }

  async getRange(tabName: string, range: string): Promise<string[][]> {
    // Generic range read for custom agent queries
  }

  async getAnalytics(platform?: string, period?: string): Promise<AnalyticsRow[]> {
    // Reads Tab 6 with optional filters
  }
}
```

### SheetsWriter

```typescript
// server/connectors/google-sheets/sheets-writer.ts

export class SheetsWriter {
  // Write queue: collects rows for 5 seconds, then batch-writes (avoids rate limits)
  private writeQueue = new Map<string, string[][]>()  // tabName → rows[]
  private flushTimer: NodeJS.Timeout | null = null

  async logPublishedPost(draft: ContentDraft, result: PublishResult): Promise<void> {
    // Appends to Tab 2 (X Posts) or Tab 3 (Reddit Posts) based on draft.platform
    const tabName = draft.platform === 'x' ? 'X Posts' : 'Reddit Posts'
    await this.queueWrite(tabName, this.formatPublishRow(draft, result))
  }

  async logInboundEvent(event: InboundEvent, taskId: number): Promise<void> {
    // Appends to Tab 4 (Inbound Events)
    await this.queueWrite('Inbound Events', [
      new Date().toISOString(), event.platform, event.type,
      `@${event.author}`, event.content.slice(0, 200),
      String(taskId), '', 'Open', ''
    ])
  }

  async logLead(event: InboundEvent, leadScore: string, notes: string): Promise<void> {
    // Appends to Tab 7 (Leads & Outreach)
    await this.queueWrite('Leads & Outreach', [
      new Date().toISOString(), event.platform, `@${event.author}`,
      event.content.slice(0, 150), leadScore, 'New', '', '', notes, ''
    ])
  }

  async updateCalendarRowStatus(rowIndex: number, status: string, postUrl?: string): Promise<void> {
    // Updates Tab 5 Status column + Post URL column for a specific row
    const sheets = await this.getSheets()
    await sheets.spreadsheets.values.update({
      spreadsheetId: this.workbookId,
      range: `'Content Calendar'!G${rowIndex}:H${rowIndex}`,
      valueInputOption: 'RAW',
      requestBody: { values: [[status, postUrl ?? '']] }
    })
  }

  async updateDashboard(): Promise<void> {
    // Recalculates and writes all summary metrics to Tab 1
    // Runs after every publish and after every inbound event batch
    const metrics = await this.calculateMetrics()
    await this.queueWrite('Dashboard', metrics)
  }

  async appendRow(tabName: string, row: string[]): Promise<void> {
    // Generic single-row append for custom agent writes
    await this.queueWrite(tabName, row)
  }

  private async queueWrite(tabName: string, row: string[]): Promise<void> {
    // Add to queue, debounce flush by 5s
    if (!this.writeQueue.has(tabName)) this.writeQueue.set(tabName, [])
    this.writeQueue.get(tabName)!.push(row)
    this.scheduledFlush()
  }

  private scheduledFlush(): void {
    if (this.flushTimer) return
    this.flushTimer = setTimeout(async () => {
      await this.flushAll()
      this.flushTimer = null
    }, 5000)
  }

  private async flushAll(): Promise<void> {
    // Capture tab names BEFORE deleting from queue (fix: keys would be empty after delete)
    const tabsWritten = Array.from(this.writeQueue.keys())
    // Batch-write all queued rows per tab in a single API call each
    for (const [tabName, rows] of this.writeQueue) {
      await withRetry(() => this.batchAppend(tabName, rows), { maxAttempts: 3, backoffMs: 2000, backoffMultiplier: 2 })
      this.writeQueue.delete(tabName)
    }
    wsBroadcast('sheets_updated', { tabsWritten, rowsWritten: tabsWritten.length })
  }
}

export const sheetsWriter = new SheetsWriter()
export const sheetsReader = new SheetsReader()
```

### Content Calendar Cron

```typescript
// server/connectors/google-sheets/calendar-cron.ts

// Runs every hour using setInterval on server boot
// (same pattern as existing usage cache refresh in server)

export async function startCalendarCron(): Promise<void> {
  setInterval(async () => {
    if (!connectorRegistry.isConnected('google-sheets')) return

    const pendingItems = await sheetsReader.getContentCalendar()
    // items where Status='Pending' AND ScheduledDate <= now + 24h

    for (const item of pendingItems) {
      const task = await createTask({
        title: `Scheduled content: ${item.contentBrief.slice(0, 60)}`,
        description: [
          `Platform: ${item.platform}`,
          `Brief: ${item.contentBrief}`,
          `Keywords: ${item.keywords}`,
          `Target: ${item.targetAudience}`,
          `Scheduled for: ${item.scheduledDate}`
        ].join('\n'),
        status: 'inbox',
        department_id: MARKETING_GROWTH_DEPT_ID,
        metadata: JSON.stringify({ calendar_row_index: item.rowIndex, platform: item.platform })
      })

      await assignTask(task.id, BUZZ_AGENT_ID)
      await sheetsWriter.updateCalendarRowStatus(item.rowIndex, 'In Progress')
      wsBroadcast('calendar_task_created', { task, calendarRowId: item.rowIndex })
    }
  }, 60 * 60 * 1000)  // every hour
}
```

---

## 8. Marketing & Growth Department

### Department Setup

```sql
-- server/db/migrations/004-connectors.sql (seed data section)
INSERT INTO departments (id, name, slug, color, description) VALUES (
  7,
  'Marketing & Growth',
  'marketing',
  '#f59e0b',
  'Manages social media presence, monitors brand mentions, publishes content, and tracks growth metrics for LawUnbox'
);
```

### Agent Roster

```sql
-- Buzz: Social Media Publisher (team_leader)
INSERT INTO agents (name, role, department_id, provider, system_prompt_addendum) VALUES (
  'Buzz', 'team_leader', 7, 'claude',
  'You are Buzz, LawUnbox''s Social Media Publisher agent...'
);

-- Scout: Brand Monitor & Community Manager (senior)
INSERT INTO agents (name, role, department_id, provider, system_prompt_addendum) VALUES (
  'Scout', 'senior', 7, 'claude',
  'You are Scout, LawUnbox''s Brand Monitor and Community Manager agent...'
);

-- Lens: Analytics & Reporting Agent (junior)
INSERT INTO agents (name, role, department_id, provider, system_prompt_addendum) VALUES (
  'Lens', 'junior', 7, 'claude',
  'You are Lens, LawUnbox''s Analytics and Reporting agent...'
);
```

### Agent Specializations

**Buzz (team_leader/claude) — Social Media Publisher**
- Handles: Content calendar tasks, CEO-assigned post tasks, publishing approved drafts
- Tools: `create_draft`, `read_sheet`, `write_sheet`, `search_platform`
- Default assignee for: scheduled calendar tasks, keyword content tasks

**Scout (senior/claude) — Brand Monitor & Community Manager**
- Handles: Inbound DM responses, mention monitoring, keyword alerts, lead logging
- Tools: `create_draft`, `read_sheet`, `write_sheet`, `search_platform`
- Default assignee for: all inbound events (DMs, mentions, keyword matches)

**Lens (junior/claude) — Analytics & Reporting**
- Handles: Weekly analytics aggregation, dashboard updates, performance summaries
- Tools: `read_sheet`, `write_sheet`, `search_platform`
- Runs on: weekly cron task auto-created by server (see `lens-cron.ts` below)

### System Prompt Addendum (injected for all Marketing agents at task spawn)

```
You are a Marketing & Growth agent for LawUnbox, a legal-tech organization that makes legal services accessible to everyone.

BRAND IDENTITY:
- Voice: Professional yet approachable. Legal expertise made accessible. Clear and confident.
- Tone: Helpful, knowledgeable, never condescending. Avoid legal jargon unless explaining it.
- Mission: Democratizing access to legal resources for individuals and startups.

BEFORE DRAFTING ANY CONTENT:
1. Always call read_sheet('Config') first to load current brand guidelines, approved hashtags, and banned words.
2. Check read_sheet('Leads & Outreach') if responding to a specific user — they may be a known contact.

PUBLISHING RULES (CRITICAL):
- NEVER publish directly to any platform.
- ALWAYS use create_draft(platform, content, taskId) — every post requires CEO approval.
- After approval and publish, update the relevant sheet using write_sheet().

AVAILABLE TOOLS:
- create_draft(platform, content, taskId, replyTo?, scheduledAt?) — submit content for CEO approval
- read_sheet(tabName, range?) — read data from the LawUnbox Google Sheet
- write_sheet(tabName, rows) — append/update rows in the LawUnbox Google Sheet
- search_platform(platform, query) — search recent posts/threads for research before drafting

AFTER EVERY COMPLETED TASK:
- Ensure relevant sheet tab is updated (post logged, lead logged, calendar status updated)
```

### Agent Tools Implementation

```typescript
// server/connectors/agent-tools.ts
// These tools are injected into agent task context when department = marketing.
// The factory function `buildConnectorTools(agentId)` is called at task spawn time,
// binding agentId via closure — same pattern used by existing task runner in server/modules/lifecycle/.

export function buildConnectorTools(agentId: number) {
  return {
  create_draft: async (params: {
    platform: ConnectorPlatform,
    content: string,
    taskId: string,
    replyTo?: string,
    scheduledAt?: string
  }) => {
    return approvalFlow.createDraft({
      platform: params.platform,
      content: params.content,
      taskId: params.taskId,
      agentId: String(agentId),              // bound at spawn time via closure
      replyTo: params.replyTo,
      scheduledAt: params.scheduledAt ? new Date(params.scheduledAt) : undefined,
      mediaUrls: [],
      metadata: {}
    })
  },

  read_sheet: async (params: { tabName: string, range?: string }) => {
    const connector = connectorRegistry.get('google-sheets')
    return connector.read!({ tabName: params.tabName, range: params.range })
  },

  write_sheet: async (params: { tabName: string, rows: string[][] }) => {
    const connector = connectorRegistry.get('google-sheets')
    return connector.write!({ tabName: params.tabName, rows: params.rows, mode: 'append' })
  },

  search_platform: async (params: { platform: ConnectorPlatform, query: string }) => {
    const connector = connectorRegistry.get(params.platform)
    // Uses platform search API — X recent search, Reddit search
    // Returns array of recent posts/threads for agent research context
  }
  } // end return object
} // end buildConnectorTools

// Called from task runner (server/modules/lifecycle/) when spawning a Marketing agent task:
//   const tools = buildConnectorTools(agent.id)
//   injectToolsIntoAgentContext(tools, taskContext)
```

### Lens Weekly Analytics Cron

```typescript
// server/connectors/lens-cron.ts
// Runs once per week (every Monday at 09:00) using setInterval-based weekly timer.
// Same pattern as calendar-cron.ts but fires weekly.

export async function startLensCron(): Promise<void> {
  const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000

  const runWeeklyReport = async () => {
    if (!connectorRegistry.isConnected('google-sheets')) return

    const task = await createTask({
      title: `Weekly Analytics Report — week of ${new Date().toISOString().slice(0, 10)}`,
      description: [
        'Generate weekly performance summary for LawUnbox social media.',
        'Steps:',
        '1. read_sheet("X Posts") — aggregate likes, retweets, impressions for last 7 days',
        '2. read_sheet("Reddit Posts") — aggregate upvotes, comments for last 7 days',
        '3. read_sheet("Inbound Events") — count DMs, mentions, keyword hits by platform',
        '4. write_sheet("Analytics") — append aggregated rows with period=weekly',
        '5. write_sheet("Dashboard") — update summary metrics section',
      ].join('\n'),
      status: 'inbox',
      department_id: MARKETING_GROWTH_DEPT_ID,
    })

    await assignTask(task.id, LENS_AGENT_ID)
    wsBroadcast('calendar_task_created', { task, calendarRowId: null })
  }

  // Run immediately on first boot if sheets connected, then weekly
  await runWeeklyReport()
  setInterval(runWeeklyReport, MS_PER_WEEK)
}

// Boot registration (add to server/connectors/registry.ts bootstrap()):
//   startLensCron()
```

### Office View Addition

```typescript
// src/components/OfficeView.tsx — add Marketing & Growth room

// New department room rendered in pixel art grid:
// - Amber/gold color scheme (#f59e0b)
// - Buzz sprite: animated typing at desk when task in_progress
// - Scout sprite: animated scanning dual screens when monitoring
// - Lens sprite: animated chart drawing when reporting
// - Department label: "Marketing & Growth"
// - Live activity indicator: pulsing when listener polling
```

---

## 9. API Routes & WebSocket Events

### REST API Routes

```typescript
// server/modules/routes/connectors.ts
// Mounted at: app.use('/api/connectors', connectorsRouter)

// ─── AUTH & CREDENTIALS ──────────────────────────────────────────────────────

// List all connectors with connection status + account info
GET    /api/connectors
→ Returns: Array<{ platform, status, accountHandle, capabilities, listenConfig }>

// Single connector health check
GET    /api/connectors/:platform/status
→ Returns: ConnectorHealth + rate limit status + account info

// Begin OAuth flow (X, Reddit, Google personal)
POST   /api/connectors/:platform/auth/start
→ Body: {} (no body needed)
→ Returns: { authUrl: string }  ← frontend opens popup to this URL

// OAuth callback (called by platform redirect)
GET    /api/connectors/:platform/auth/callback?code=...&state=...
→ Exchanges code for tokens, saves credentials, registers connector
→ Redirects to: /connectors?connected=:platform (closes popup, updates UI)

// Service account upload (Google Sheets only)
POST   /api/connectors/google-sheets/auth/service-account
→ Body: { serviceAccountJson: string }
→ Returns: { success: boolean, clientEmail: string }

// Disconnect and revoke credentials
POST   /api/connectors/:platform/disconnect
→ Stops listener, unregisters connector, deletes credentials from DB
→ Returns: { success: boolean }

// Test connection health
POST   /api/connectors/:platform/test
→ Returns: ConnectorHealth (live check, not cached)

// ─── LISTENER CONFIG ─────────────────────────────────────────────────────────

// Get current listen config
GET    /api/connectors/:platform/listen-config
→ Returns: ListenConfig

// Update listen config (toggles, keywords, poll interval)
PUT    /api/connectors/:platform/listen-config
→ Body: Partial<ListenConfig>
→ Restarts listener with new config
→ Returns: ListenConfig (updated)

// Manual listener control
POST   /api/connectors/:platform/listen/start
→ Starts listener if stopped (e.g. after error recovery)
POST   /api/connectors/:platform/listen/stop
→ Stops listener without disconnecting

// ─── DRAFTS ──────────────────────────────────────────────────────────────────

// List drafts (filterable)
GET    /api/connectors/drafts?status=pending_approval&platform=x
→ Returns: ContentDraft[] paginated

// Single draft
GET    /api/connectors/drafts/:id
→ Returns: ContentDraft + linked task summary

// Create draft (called by agent tools — also callable by CEO directly)
POST   /api/connectors/drafts
→ Body: { platform, content, taskId, replyTo?, scheduledAt? }
→ Returns: ContentDraft

// Edit draft content (inline edit in UI before approving)
PATCH  /api/connectors/drafts/:id
→ Body: { content?, scheduledAt? }
→ Only allowed when status = 'pending_approval'
→ Returns: ContentDraft (updated)

// Approve → triggers publish (or schedules)
POST   /api/connectors/drafts/:id/approve
→ Returns: { success: boolean, publishedUrl?: string }

// Reject with optional reason
POST   /api/connectors/drafts/:id/reject
→ Body: { reason?: string }
→ Returns: { success: boolean }

// Delete pending draft
DELETE /api/connectors/drafts/:id
→ Only allowed when status = 'pending_approval' or 'rejected'

// ─── GOOGLE SHEETS ───────────────────────────────────────────────────────────

// List tabs in connected workbook
GET    /api/connectors/google-sheets/tabs
→ Returns: Array<{ name, rowCount, lastModified }>

// Read a range from a tab
GET    /api/connectors/google-sheets/read?tab=Config&range=A2:B50
→ Returns: ReadResult

// Write rows to a tab
POST   /api/connectors/google-sheets/write
→ Body: WritePayload
→ Returns: WriteResult

// Set/update workbook ID
POST   /api/connectors/google-sheets/workbook
→ Body: { url: string }  ← paste full Google Sheets URL
→ Returns: { spreadsheetId, title, tabCount }

// ─── INBOUND EVENTS ──────────────────────────────────────────────────────────

// List inbound events (paginated, filterable)
GET    /api/connectors/events?platform=x&type=dm&limit=50&offset=0
→ Returns: InboundEvent[] + linked task IDs

// Single event detail
GET    /api/connectors/events/:id
→ Returns: InboundEvent + linked task

// ─── STATS ───────────────────────────────────────────────────────────────────

// Aggregate connector stats
GET    /api/connectors/stats
→ Returns: {
    drafts: { pending, published, rejected },
    events: { total, byPlatform, byType },
    publishRate: number,   // published / (published + rejected)
    topKeywords: string[]
  }
```

### WebSocket Events

All new events use existing `wsBroadcast()` infrastructure in `server/ws/`.

```typescript
// New event types added to existing WebSocket server

'connector_status'
  Payload: { platform: ConnectorPlatform, status: 'connected' | 'disconnected' | 'auth_expired' | 'error', accountHandle?: string, errorMessage?: string }
  Triggers: on connect, disconnect, token failure, error recovery
  Frontend: updates ConnectorCard badge in real-time

'connector_event'
  Payload: { event: InboundEvent, taskId: number }
  Triggers: every new inbound DM / mention / keyword hit
  Frontend: ConnectorMonitor live feed + badge count on Connectors nav item

'draft_created'
  Payload: { draft: ContentDraft }
  Triggers: agent calls create_draft (or CEO creates manually)
  Frontend: DraftApprovalQueue shows new card + badge count on "Drafts" tab

'draft_published'
  Payload: { draft: ContentDraft, result: PublishResult }
  Triggers: successful publish after approval
  Frontend: draft moves to Published tab + linked task marked done

'draft_rejected'
  Payload: { draftId: string, reason: string }
  Triggers: CEO rejects draft (UI or Discord)
  Frontend: draft moves to Rejected tab + task shows rejection comment

'draft_failed'
  Payload: { draftId: string, platform: ConnectorPlatform, errorMessage: string }
  Triggers: publish() fails after all retry attempts exhausted
  Frontend: draft moves to Failed tab with [Retry] button — distinct from draft_published

'sheets_updated'
  Payload: { tabsWritten: string[], rowsWritten: number }
  Triggers: after any sheets flush (batched write completes)
  Frontend: optional status toast in ConnectorsPanel

'calendar_task_created'
  Payload: { task: Task, calendarRowId: number }
  Triggers: content calendar cron picks up a pending calendar item
  Frontend: new task appears in TaskBoard under Marketing & Growth
```

### Navigation Changes

```typescript
// src/App.tsx — add Connectors to sidebar navigation

// New top-level nav section: "Connectors"
// Sub-routes:
//   /connectors          → ConnectorsPanel (auth + listener config)
//   /connectors/drafts   → DraftApprovalQueue
//   /connectors/monitor  → ConnectorMonitor (live inbound feed)
//   /connectors/stats    → ConnectorStats (aggregate dashboard)

// Badge on nav item: pending draft count (draft_created WebSocket event)
```

---

## 10. Error Handling, Rate Limiting & Retry

### Rate Limits Per Platform

```
X (Twitter) — Free/Basic tier:
  Write: 500 tweets/month (Free), 3000/month (Basic)
  Read: 100 requests / 15 min (search), 75 read requests / 15 min (DMs)
  Strategy:
    → Track monthly tweet count in connector_stats table
    → Warn CEO at 80% of monthly limit (UI warning + Discord alert)
    → At 100%: queue approved drafts, show "Monthly limit reached — queued for [reset date]"
    → Minimum poll interval: 60 seconds for all listeners
    → 429 responses: back off for Retry-After header value, then double interval temporarily

Reddit:
  Rate limit: 60 requests/minute (OAuth authenticated)
  Strategy:
    → 60s poll interval by default (safe for 1 request/type per poll)
    → Exponential backoff on 429: 60s → 120s → 240s → broadcast error + alert
    → reddit-listener tracks request count per minute in memory

Google Sheets:
  Rate limit: 300 read+write requests/minute per project, 100 req/100s per user
  Strategy:
    → 5-second write queue debounce (SheetsWriter batch writes)
    → Multiple tabs flushed in one pass (1 API call per tab)
    → Read operations: cache Config tab for 5 minutes (rarely changes)
    → On quota error: hold queue in memory up to 5 min, then retry
```

### Retry Wrapper

```typescript
// server/connectors/retry.ts

export interface RetryOptions {
  maxAttempts: number        // default: 3
  backoffMs: number          // default: 1000ms
  backoffMultiplier: number  // default: 2 (exponential)
  onRetry?: (attempt: number, error: Error) => void
}

export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions): Promise<T> {
  let lastError: Error
  for (let attempt = 1; attempt <= options.maxAttempts; attempt++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error as Error
      const isRetryable = isRetryableError(error)
      if (!isRetryable || attempt === options.maxAttempts) throw error
      const delay = getDelay(error, options, attempt)
      options.onRetry?.(attempt, lastError)
      await sleep(delay)
    }
  }
  throw lastError!
}

function isRetryableError(error: unknown): boolean {
  if (error instanceof ApiError) {
    return [429, 500, 502, 503, 504].includes(error.statusCode)
    // 401 → not retryable here (handled by token refresh layer)
    // 403 → not retryable (permissions issue)
    // 400 → not retryable (malformed request)
  }
  return error instanceof NetworkError  // connection reset, timeout
}

function getDelay(error: unknown, options: RetryOptions, attempt: number): number {
  // If server sends Retry-After header (rate limit), respect it
  if (error instanceof ApiError && error.retryAfter) {
    return error.retryAfter * 1000
  }
  // Otherwise exponential backoff
  return options.backoffMs * Math.pow(options.backoffMultiplier, attempt - 1)
}
```

### Error States & Recovery

```
TOKEN EXPIRED:
  1. Auth module detects expiry (within 5 min or on 401 response)
  2. Attempt token refresh (1 try)
  3. If refresh succeeds → update credentialStore → continue normally
  4. If refresh fails:
     → connector.disconnect() (internal — does NOT delete credentials)
     → broadcast connector_status { status: 'auth_expired' }
     → listener stops polling (pauses, cursor state preserved)
     → UI: ConnectorCard shows ⚠️ "Re-connect" button
     → Discord alert: "⚠️ [Platform] connector auth expired. Re-connect at: [Claw-Empire URL]"
  5. CEO re-connects → new OAuth flow → listener resumes from last_seen_id (no events lost)

PUBLISH FAILED (after retries exhausted):
  1. draft.status = 'failed'
  2. Task comment: "Publish failed after 3 attempts: [error message]. Please retry."
  3. wsBroadcast('draft_failed', { draftId, platform, errorMessage })   ← dedicated event (not draft_published)
  4. DraftApprovalQueue shows draft in "Failed" tab with [Retry] button
  5. Error logged to connector_error_log table
  6. Draft is NOT deleted — CEO can retry (re-triggers approve() → publish()) or delete manually

LISTENER POLL ERROR (network/API error):
  1. withRetry handles transient errors up to 3x
  2. After 3 failures: broadcast connector_status { status: 'error' }
  3. Listener pauses (does NOT stop — tries to self-heal)
  4. Reconnect attempt after 5 min backoff
  5. cursor state preserved — resumes from last_seen_id (no duplicate events)
  6. Error logged to connector_error_log

SHEETS WRITE FAILED (after retries):
  1. Failed rows saved to server/logs/sheets-failed-writes.jsonl (local fallback)
  2. UI: warning badge on Google Sheets ConnectorCard
  3. Manual [Retry Failed Writes] button in ConnectorsPanel
  4. wsBroadcast('connector_status', { platform: 'google-sheets', status: 'degraded' })

RATE LIMIT HIT (X monthly cap):
  1. x-publisher detects limit approaching (tracks count in connector_stats)
  2. At 80%: Discord alert + UI warning in ConnectorCard stats section
  3. At 100%: approved drafts queued in connector_publish_queue table with scheduled_after = next month's 1st
  4. UI: "Post limit reached. 3 posts queued for [date]."
  5. CEO option: [View Queue] [Cancel All Queued]

PUBLISH QUEUE PROCESSOR:
  A queue processor runs on server boot and every hour (setInterval, 1 hour) as part of
  approval-flow.ts bootstrap. It dequeues and publishes any items whose scheduled_after <= now:

  async function processPublishQueue(): Promise<void> {
    const due = await db.all(
      `SELECT q.*, d.* FROM connector_publish_queue q
       JOIN connector_drafts d ON d.id = q.draft_id
       WHERE q.scheduled_after <= CURRENT_TIMESTAMP
       ORDER BY q.created_at ASC`
    )
    for (const item of due) {
      await approvalFlow.publish(item)                  // reuses existing publish() path
      await db.run(`DELETE FROM connector_publish_queue WHERE id = ?`, [item.id])
    }
  }

  // Called from ApprovalFlow constructor and on server boot:
  //   processPublishQueue()                          ← run immediately on boot
  //   setInterval(processPublishQueue, 60 * 60 * 1000)  ← then every hour
```

### Error Log Table

```sql
CREATE TABLE connector_error_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform TEXT NOT NULL,
  operation TEXT NOT NULL,
    -- 'publish' | 'listen_poll' | 'auth_refresh' | 'sheets_write' | 'sheets_read'
  error_code TEXT,               -- HTTP status or internal error code
  error_message TEXT NOT NULL,
  context_json TEXT,             -- { draft_id, event_id, tab_name, etc. }
  attempts INTEGER DEFAULT 1,
  resolved_at DATETIME,          -- null until resolved
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

## 11. Testing Strategy

### Unit Tests

```
server/connectors/
├── registry.test.ts
│   → register() and get() lifecycle
│   → throws on get() for unregistered platform
│   → isConnected() returns false before register, true after
│   → bootstrap() loads and registers all saved credentials
│   → unregister() removes connector and stops listener
│
├── credential-store.test.ts
│   → save() encrypts tokens before DB write
│   → load() decrypts correctly
│   → loadAll() returns all platforms
│   → delete() removes entry
│   → handles missing credential gracefully (returns null)
│
├── approval-flow.test.ts
│   → createDraft() inserts DB row with status=pending_approval
│   → createDraft() broadcasts draft_created WS event
│   → createDraft() calls sendDiscordNotification()
│   → approve() → publish() → status becomes published
│   → approve() with scheduledAt → status=approved, queued (no immediate publish)
│   → reject() → status=rejected, task comment added
│   → reject() → broadcasts draft_rejected WS event
│   → cannot approve already-published draft
│   → Discord reaction maps to correct draft via discord_message_id
│
├── inbound-router.test.ts
│   → duplicate event (same platform+id) → only one task created
│   → event persisted to connector_inbound_events table
│   → task created with correct department_id (Marketing)
│   → DM → assigned to Scout
│   → mention → assigned to Scout
│   → keyword_match → assigned to Scout
│   → task_update WS event broadcast
│   → connector_event WS event broadcast
│   → sheets logging called if sheets connector connected
│   → sheets logging NOT called if sheets not connected
│
├── retry.test.ts
│   → retries on 429, 500, 502, 503, 504
│   → does NOT retry on 400, 403
│   → uses Retry-After header when present
│   → exponential backoff applied correctly
│   → throws after maxAttempts exhausted
│
├── x/x-publisher.test.ts
│   → formats tweet payload correctly
│   → formats reply payload with in_reply_to_tweet_id
│   → returns PublishResult with id + url
│   → throws ApiError on 403 (not retried)
│
├── x/x-listener.test.ts
│   → pollDMs() emits InboundEvent for each new DM
│   → cursor (last_seen_id) advances after each poll
│   → dedup: same DM ID across two polls → single event emitted
│   → stop() clears interval
│   → respects enableDMs/enableMentions/enableKeywords toggles
│
├── reddit/reddit-publisher.test.ts
│   → formats submit payload correctly (sr, kind, title, text)
│   → returns PublishResult with url + id
│
├── reddit/reddit-listener.test.ts
│   → same cursor + dedup tests as x-listener
│
├── google-sheets/sheets-reader.test.ts
│   → getContentCalendar() filters correctly by Status and Date
│   → getConfig() returns key-value map
│   → getRange() returns correct rows
│
└── google-sheets/sheets-writer.test.ts
    → logPublishedPost() queues write to correct tab (X Posts vs Reddit Posts)
    → flushAll() batches multiple tabs into separate API calls
    → failed write saved to sheets-failed-writes.jsonl
    → debounce: two writes within 5s → single API call
```

### Integration Tests

```
server/connectors/integration/
├── x-flow.test.ts
│   Full flow with mocked X API (MSW / vi.mock):
│   → OAuth callback → credentials stored → listener starts
│   → Mock X DM → InboundEvent emitted → Task created in DB
│   → Agent creates draft → draft in DB with pending_approval
│   → Approve draft → mock X tweet API called → draft published
│   → Sheets append called with correct post data
│
├── reddit-flow.test.ts
│   Same pattern for Reddit:
│   → Mock Reddit message → task created → draft → approved → published
│
├── sheets-flow.test.ts
│   → Mock content calendar with 2 pending rows
│   → Cron fires → 2 tasks created → calendar rows set to 'In Progress'
│   → Agent drafts content → approved → published
│   → Calendar rows set to 'Published' + post URLs filled
│
└── approval-discord.test.ts
    → Draft created → Discord message sent (mock Discord API)
    → Mock reaction_add event received by discord-receiver
    → Draft ID resolved from discord_message_id
    → Draft approved → publish triggered
    → Mock X API confirms tweet posted
```

### Test Conventions

```
- Testing framework: vitest (existing project convention)
- API mocking: vi.mock() for googleapis, vi.mock() for node-fetch/X API
- DB: in-memory SQLite (same pattern as existing persistence.test.ts)
- No real API calls in any test
- Each test file is independently runnable
- Mock fixtures co-located with test files in __fixtures__/ subdirectory
```

---

## 12. Database Schema

```sql
-- server/db/migrations/004-connectors.sql

-- ─── CREDENTIALS ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS connector_credentials (
  platform              TEXT PRIMARY KEY,
  account_handle        TEXT NOT NULL,
  access_token_enc      TEXT NOT NULL,        -- AES-256 encrypted
  refresh_token_enc     TEXT,                 -- AES-256 encrypted, nullable
  expires_at            DATETIME,
  scopes                TEXT NOT NULL,        -- JSON array
  auth_mode             TEXT DEFAULT 'oauth', -- 'oauth' | 'service_account'
  extra_json            TEXT,                 -- platform-specific extras
  created_at            DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at            DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ─── OAUTH STATE (CSRF prevention) ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS connector_oauth_states (
  state                 TEXT PRIMARY KEY,
  platform              TEXT NOT NULL,
  code_verifier         TEXT,                 -- for PKCE flows
  expires_at            DATETIME NOT NULL,    -- TTL: 10 minutes
  created_at            DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ─── LISTENER STATE (cursor tracking) ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS connector_listener_state (
  platform              TEXT NOT NULL,
  event_type            TEXT NOT NULL,        -- 'dm' | 'mention' | 'keyword'
  last_seen_id          TEXT,                 -- platform's own ID for cursor
  last_polled_at        DATETIME,
  PRIMARY KEY (platform, event_type)
);

-- ─── LISTENER CONFIG (per platform) ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS connector_listen_config (
  platform              TEXT PRIMARY KEY,
  enable_dms            INTEGER DEFAULT 1,    -- boolean
  enable_mentions       INTEGER DEFAULT 1,
  enable_keywords       INTEGER DEFAULT 1,
  keywords_json         TEXT DEFAULT '[]',    -- JSON string array
  subreddits_json       TEXT DEFAULT '[]',    -- Reddit-specific JSON string array
  poll_interval_ms      INTEGER DEFAULT 60000
);

-- ─── INBOUND EVENTS ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS connector_inbound_events (
  id                    TEXT NOT NULL,        -- platform's own event ID
  platform              TEXT NOT NULL,
  type                  TEXT NOT NULL,        -- 'dm' | 'mention' | 'keyword_match' | 'reply'
  author                TEXT NOT NULL,
  content               TEXT NOT NULL,
  url                   TEXT,
  task_id               INTEGER REFERENCES tasks(id),
  metadata_json         TEXT,
  received_at           DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (platform, id)
);

-- ─── DRAFTS ───────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS connector_drafts (
  id                    TEXT PRIMARY KEY,     -- UUID
  task_id               INTEGER REFERENCES tasks(id),
  agent_id              INTEGER REFERENCES agents(id),
  platform              TEXT NOT NULL,
  content               TEXT NOT NULL,
  media_urls_json       TEXT DEFAULT '[]',
  reply_to_id           TEXT,                 -- platform post ID to reply to
  scheduled_at          DATETIME,
  status                TEXT NOT NULL DEFAULT 'pending_approval',
    -- pending_approval | approved | rejected | published | failed
  discord_message_id    TEXT,                 -- Discord message ID for reaction approval
  platform_post_id      TEXT,                 -- filled after publish
  platform_post_url     TEXT,
  published_at          DATETIME,
  rejection_reason      TEXT,
  created_at            DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at            DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ─── PUBLISH QUEUE (rate limit overflow) ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS connector_publish_queue (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  draft_id              TEXT REFERENCES connector_drafts(id),
  platform              TEXT NOT NULL,
  scheduled_after       DATETIME NOT NULL,    -- when rate limit resets
  created_at            DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ─── CONNECTOR SETTINGS (per platform) ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS connector_settings (
  platform              TEXT NOT NULL,
  key                   TEXT NOT NULL,
  value                 TEXT NOT NULL,
  PRIMARY KEY (platform, key)
  -- Used for: google-sheets → spreadsheetId, x → userId (for mention polling)
);

-- ─── STATS (monthly counters for rate limit tracking) ─────────────────────────
CREATE TABLE IF NOT EXISTS connector_stats (
  platform              TEXT NOT NULL,
  metric                TEXT NOT NULL,        -- 'tweets_this_month' | 'posts_this_month' etc.
  value                 INTEGER DEFAULT 0,
  period_start          DATE NOT NULL,        -- first day of the current month
  updated_at            DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (platform, metric, period_start)
);

-- ─── ERROR LOG ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS connector_error_log (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  platform              TEXT NOT NULL,
  operation             TEXT NOT NULL,
  error_code            TEXT,
  error_message         TEXT NOT NULL,
  context_json          TEXT,
  attempts              INTEGER DEFAULT 1,
  resolved_at           DATETIME,
  created_at            DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ─── TASKS TABLE EXTENSION ───────────────────────────────────────────────────
-- The existing `tasks` table does not have connector-related columns.
-- These columns are added in this migration to support inbound event task creation.
ALTER TABLE tasks ADD COLUMN source TEXT;                 -- 'connector' | NULL (existing tasks unaffected)
ALTER TABLE tasks ADD COLUMN source_platform TEXT;        -- 'x' | 'reddit' | etc.
ALTER TABLE tasks ADD COLUMN source_event_id TEXT;        -- platform's own event ID
ALTER TABLE tasks ADD COLUMN source_url TEXT;             -- link to original post/DM

-- ─── DEPARTMENT SEED ──────────────────────────────────────────────────────────
INSERT OR IGNORE INTO departments (id, name, slug, color, description)
VALUES (7, 'Marketing & Growth', 'marketing', '#f59e0b',
  'Manages social media presence, monitors brand mentions, publishes content, and tracks growth metrics for LawUnbox');

-- ─── AGENT SEED ───────────────────────────────────────────────────────────────
INSERT OR IGNORE INTO agents (name, role, department_id, provider, status)
VALUES ('Buzz', 'team_leader', 7, 'claude', 'idle');

INSERT OR IGNORE INTO agents (name, role, department_id, provider, status)
VALUES ('Scout', 'senior', 7, 'claude', 'idle');

INSERT OR IGNORE INTO agents (name, role, department_id, provider, status)
VALUES ('Lens', 'junior', 7, 'claude', 'idle');
```

---

## 13. Phase 2 Readiness

When adding Instagram, LinkedIn, or Threads (Phase 2), the following is all that's needed:

### Checklist for Adding a New Platform

```
1. Create server/connectors/<platform>/ directory:
   ├── <platform>-connector.ts    → implement IConnector interface
   ├── <platform>-auth.ts         → OAuth flow (same pattern as X/Reddit)
   ├── <platform>-publisher.ts    → platform-specific publish logic
   ├── <platform>-listener.ts     → polling for DMs/mentions/keywords
   └── <platform>-types.ts        → platform-specific types

2. Add platform to ConnectorPlatform union type in types.ts

3. Register in ConnectorRegistry.bootstrap():
   case 'instagram': return new InstagramConnector()

4. Add OAuth callback route:
   GET /api/connectors/instagram/auth/callback

5. Add ConnectorCard in ConnectorsPanel.tsx:
   <ConnectorCard platform="instagram" ... />

6. Add sheet tab for new platform in LawUnbox workbook
   → Update sheetsWriter.logPublishedPost() to handle new platform

7. Write unit tests + integration test for the new platform

Nothing else changes:
  ✅ IConnector interface — already covers all platforms
  ✅ ConnectorRegistry — auto-handles any registered platform
  ✅ InboundRouter — routes any InboundEvent regardless of platform
  ✅ ApprovalFlow — works for any platform implementing publish()
  ✅ DraftApprovalQueue — renders any platform draft
  ✅ WebSocket events — all platform-agnostic
  ✅ API routes — :platform parameter handles any registered platform
  ✅ DB tables — platform column handles any string value
  ✅ ConnectorMonitor — renders any InboundEvent
```

### Platform-Specific Notes for Phase 2

```
Instagram:
  → Requires Facebook App + Instagram Graph API
  → Supports: feed posts (image required), reels, stories
  → DMs: Instagram Messaging API (webhook-based, not polling)
  → Note: image upload required for all posts — agent will need media handling

LinkedIn:
  → LinkedIn Marketing API (requires company page access)
  → Supports: text posts, article shares, company updates
  → DMs: LinkedIn Messaging API
  → Stricter rate limits: 100 API calls/day for free tier

Threads:
  → Meta Threads API (launched 2024)
  → Similar to X in structure
  → Supports: text posts, replies, media posts
  → OAuth via Facebook Login
```

---

## Summary

| Section | Scope |
|---|---|
| IConnector Interface | Single contract all platforms implement |
| ConnectorRegistry | Singleton routing all connector operations |
| Credential Store | AES-256 encrypted tokens in SQLite |
| X Auth | OAuth 2.0 PKCE, auto token refresh |
| Reddit Auth | OAuth 2.0 confidential client |
| Google Sheets Auth | Service account (recommended) or personal OAuth |
| ConnectorsPanel | Dedicated UI section, separate from AI providers |
| Inbound Flow | Polling loops → InboundRouter → Task auto-creation → Scout agent |
| Outbound Flow | Agent draft → Discord + UI approval → publish → Sheets log |
| Google Sheets | 8-tab LawUnbox workbook: Dashboard, X Posts, Reddit, Inbound, Calendar, Analytics, Leads, Config |
| Marketing Dept | Buzz (publisher), Scout (monitor), Lens (analytics) |
| API Routes | 25+ endpoints covering auth, listeners, drafts, sheets, events, stats |
| WebSocket Events | 7 new events, all using existing broadcast infrastructure |
| Error Handling | Per-platform rate limits, retry with backoff, 5 distinct error states |
| Testing | Unit + integration tests, vitest, no real API calls |
| DB Schema | 10 new tables, 1 new department, 3 new agents |
| Phase 2 | 7-step checklist, zero changes to existing system |
