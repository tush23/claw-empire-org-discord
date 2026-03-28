# Social Media Connectors — Phase 1: Foundation & Google Sheets

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Establish the full connector infrastructure (types, registry, credential store, retry, DB schema, seeds) and implement a working Google Sheets connector with reader, writer, and calendar cron.

**Architecture:** Connector-as-Module pattern — every platform implements `IConnector`. `ConnectorRegistry` is a singleton bootstrapped at server start. Credentials stored AES-256-GCM encrypted in SQLite using existing `encryptSecret`/`decryptSecret` from `server/oauth/helpers.ts`. All DB ops are synchronous (`node:sqlite` / `DatabaseSync`).

**Tech Stack:** TypeScript, node:sqlite (DatabaseSync), express, vitest, msw, googleapis (install required)

**Spec:** `docs/superpowers/specs/2026-03-27-social-media-connectors-design.md`

---

## File Map

### Created (Phase 1)
- `server/connectors/types.ts` — IConnector interface + all shared types
- `server/connectors/registry.ts` — ConnectorRegistry singleton + createConnector factory
- `server/connectors/credential-store.ts` — AES-256-GCM encrypted credential storage
- `server/connectors/retry.ts` — Shared retry wrapper with exponential backoff
- `server/connectors/google-sheets/sheets-types.ts` — Google Sheets-specific types
- `server/connectors/google-sheets/sheets-auth.ts` — Google OAuth2 / service account
- `server/connectors/google-sheets/sheets-reader.ts` — Read rows/ranges/config/calendar
- `server/connectors/google-sheets/sheets-writer.ts` — Batch-write with 5s debounce
- `server/connectors/google-sheets/sheets-connector.ts` — IConnector implementation
- `server/connectors/google-sheets/calendar-cron.ts` — Hourly content calendar task creator

### Modified (Phase 1)
- `server/modules/bootstrap/schema/base-schema.ts` — Add connector tables (CREATE TABLE IF NOT EXISTS)
- `server/modules/bootstrap/schema/task-schema-migrations.ts` — Add ALTER TABLE tasks for source_* columns
- `server/modules/bootstrap/schema/seeds.ts` — Add Marketing & Growth dept + Buzz/Scout/Lens agents
- `server/modules/lifecycle.ts` — Bootstrap ConnectorRegistry + start crons on server boot

### Test Files (Phase 1)
- `server/connectors/registry.test.ts`
- `server/connectors/credential-store.test.ts`
- `server/connectors/retry.test.ts`
- `server/connectors/google-sheets/sheets-reader.test.ts`
- `server/connectors/google-sheets/sheets-writer.test.ts`

---

## Task 1: Install googleapis

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Install googleapis**

```bash
cd /Users/lawunbox/Documents/LawUnbox/Lawubox_thitngs/paper/claw-empire
pnpm add googleapis
```

Expected output: `+ googleapis X.X.X` added to dependencies

- [ ] **Step 2: Verify types available**

```bash
pnpm add -D @types/googleapis
```

> Note: `googleapis` ships its own types. If the above errors, skip it — types are bundled.

- [ ] **Step 3: Commit**

```bash
git add package.json pnpm-lock.yaml
git commit -m "chore(connectors): add googleapis dependency"
```

---

## Task 2: Core Types

**Files:**
- Create: `server/connectors/types.ts`
- Create: `server/connectors/types.test.ts`

- [ ] **Step 1: Write the failing type test**

```typescript
// server/connectors/types.test.ts
import { describe, it, expect } from 'vitest'
import type { IConnector, ConnectorPlatform, ConnectorCapability, InboundEvent, ContentDraft, ListenConfig } from './types.js'

describe('ConnectorPlatform type', () => {
  it('accepts valid platform values', () => {
    const platforms: ConnectorPlatform[] = ['x', 'reddit', 'google-sheets', 'instagram', 'linkedin', 'threads']
    expect(platforms).toHaveLength(6)
  })

  it('InboundEvent has required fields', () => {
    const event: InboundEvent = {
      id: 'evt_1',
      platform: 'x',
      type: 'dm',
      author: 'testuser',
      content: 'hello',
      metadata: {},
      receivedAt: new Date(),
    }
    expect(event.id).toBe('evt_1')
    expect(event.platform).toBe('x')
  })

  it('ContentDraft has required fields', () => {
    const draft: ContentDraft = {
      id: 'draft_1',
      platform: 'x',
      agentId: 'agent_1',
      taskId: 'task_1',
      content: 'Hello world',
      metadata: {},
    }
    expect(draft.content).toBe('Hello world')
  })

  it('ListenConfig defaults are valid', () => {
    const config: ListenConfig = {
      enableDMs: true,
      enableMentions: false,
      enableKeywords: true,
      keywords: ['lawunbox'],
      pollIntervalMs: 60000,
    }
    expect(config.pollIntervalMs).toBeGreaterThanOrEqual(30000)
  })
})
```

- [ ] **Step 2: Run to verify it fails**

```bash
cd /Users/lawunbox/Documents/LawUnbox/Lawubox_thitngs/paper/claw-empire
npx vitest run server/connectors/types.test.ts
```

Expected: FAIL — `Cannot find module './types.js'`

- [ ] **Step 3: Create the types file**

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
  id: string
  platform: ConnectorPlatform
  type: 'dm' | 'mention' | 'keyword_match' | 'reply'
  author: string
  content: string
  url?: string
  metadata: Record<string, unknown>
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
  replyTo?: string
  metadata: Record<string, unknown>
}

export interface PublishResult {
  platformPostId: string
  platformPostUrl: string
  publishedAt: Date
  metadata: Record<string, unknown>
}

export interface ListenConfig {
  enableDMs: boolean
  enableMentions: boolean
  enableKeywords: boolean
  keywords: string[]
  subreddits?: string[]
  pollIntervalMs: number
}

export interface ReadQuery {
  tabName: string
  range?: string
  filters?: Record<string, string>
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
  rangeStart?: string
}

export interface WriteResult {
  rowsWritten: number
  updatedRange: string
}

export interface IConnector {
  readonly platform: ConnectorPlatform
  readonly capabilities: ConnectorCapability[]

  connect(credentials: ConnectorCredentials): Promise<void>
  disconnect(): Promise<void>
  healthCheck(): Promise<ConnectorHealth>

  publish?(draft: ContentDraft): Promise<PublishResult>

  startListening?(config: ListenConfig): Promise<void>
  stopListening?(): Promise<void>
  onEvent?: (handler: (event: InboundEvent) => void) => void

  read?(query: ReadQuery): Promise<ReadResult>
  write?(payload: WritePayload): Promise<WriteResult>
}

// StoredDraft — DB row shape returned from connector_drafts
export interface StoredDraft {
  id: string
  task_id: string | null
  agent_id: string | null
  platform: ConnectorPlatform
  content: string
  media_urls_json: string
  reply_to_id: string | null
  scheduled_at: string | null
  status: 'pending_approval' | 'approved' | 'rejected' | 'published' | 'failed'
  discord_message_id: string | null
  platform_post_id: string | null
  platform_post_url: string | null
  published_at: string | null
  rejection_reason: string | null
  created_at: string
  updated_at: string
}
```

- [ ] **Step 4: Run tests**

```bash
npx vitest run server/connectors/types.test.ts
```

Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add server/connectors/types.ts server/connectors/types.test.ts
git commit -m "feat(connectors): add core IConnector types"
```

---

## Task 3: Retry Wrapper

**Files:**
- Create: `server/connectors/retry.ts`
- Create: `server/connectors/retry.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// server/connectors/retry.test.ts
import { describe, it, expect, vi } from 'vitest'
import { withRetry } from './retry.js'

describe('withRetry', () => {
  it('returns result on first success', async () => {
    const fn = vi.fn().mockResolvedValue('ok')
    const result = await withRetry(fn, { maxAttempts: 3, backoffMs: 10, backoffMultiplier: 2 })
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('retries on 5xx errors and eventually succeeds', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('server error'), { statusCode: 500 }))
      .mockRejectedValueOnce(Object.assign(new Error('server error'), { statusCode: 503 }))
      .mockResolvedValue('ok')
    const result = await withRetry(fn, { maxAttempts: 3, backoffMs: 1, backoffMultiplier: 2 })
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('throws immediately on 400 (non-retryable)', async () => {
    const err = Object.assign(new Error('bad request'), { statusCode: 400 })
    const fn = vi.fn().mockRejectedValue(err)
    await expect(withRetry(fn, { maxAttempts: 3, backoffMs: 1, backoffMultiplier: 2 }))
      .rejects.toMatchObject({ statusCode: 400 })
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('throws immediately on 403 (non-retryable)', async () => {
    const err = Object.assign(new Error('forbidden'), { statusCode: 403 })
    const fn = vi.fn().mockRejectedValue(err)
    await expect(withRetry(fn, { maxAttempts: 3, backoffMs: 1, backoffMultiplier: 2 }))
      .rejects.toMatchObject({ statusCode: 403 })
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('throws after maxAttempts exhausted', async () => {
    const fn = vi.fn().mockRejectedValue(Object.assign(new Error('fail'), { statusCode: 500 }))
    await expect(withRetry(fn, { maxAttempts: 3, backoffMs: 1, backoffMultiplier: 2 }))
      .rejects.toMatchObject({ statusCode: 500 })
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('respects Retry-After when present', async () => {
    const start = Date.now()
    const err = Object.assign(new Error('rate limited'), { statusCode: 429, retryAfter: 0.05 })
    const fn = vi.fn()
      .mockRejectedValueOnce(err)
      .mockResolvedValue('ok')
    await withRetry(fn, { maxAttempts: 3, backoffMs: 1, backoffMultiplier: 2 })
    expect(Date.now() - start).toBeGreaterThanOrEqual(40)
  })

  it('calls onRetry callback with attempt number', async () => {
    const onRetry = vi.fn()
    const fn = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('fail'), { statusCode: 500 }))
      .mockResolvedValue('ok')
    await withRetry(fn, { maxAttempts: 3, backoffMs: 1, backoffMultiplier: 2, onRetry })
    expect(onRetry).toHaveBeenCalledWith(1, expect.any(Error))
  })
})
```

- [ ] **Step 2: Run to verify it fails**

```bash
npx vitest run server/connectors/retry.test.ts
```

Expected: FAIL — `Cannot find module './retry.js'`

- [ ] **Step 3: Write implementation**

```typescript
// server/connectors/retry.ts

export interface RetryOptions {
  maxAttempts: number
  backoffMs: number
  backoffMultiplier: number
  onRetry?: (attempt: number, error: Error) => void
}

function isRetryable(error: unknown): boolean {
  if (error && typeof error === 'object' && 'statusCode' in error) {
    const status = (error as { statusCode: number }).statusCode
    return [429, 500, 502, 503, 504].includes(status)
  }
  // Network errors (ECONNRESET, ETIMEDOUT, etc.)
  if (error instanceof Error && ['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND'].includes((error as NodeJS.ErrnoException).code ?? '')) {
    return true
  }
  return false
}

function getDelayMs(error: unknown, options: RetryOptions, attempt: number): number {
  if (error && typeof error === 'object' && 'retryAfter' in error) {
    const retryAfter = (error as { retryAfter: number }).retryAfter
    if (typeof retryAfter === 'number' && retryAfter > 0) {
      return retryAfter * 1000
    }
  }
  return options.backoffMs * Math.pow(options.backoffMultiplier, attempt - 1)
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions): Promise<T> {
  let lastError: Error = new Error('unknown')
  for (let attempt = 1; attempt <= options.maxAttempts; attempt++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error as Error
      if (!isRetryable(error) || attempt === options.maxAttempts) {
        throw error
      }
      options.onRetry?.(attempt, lastError)
      const delay = getDelayMs(error, options, attempt)
      await sleep(delay)
    }
  }
  throw lastError
}
```

- [ ] **Step 4: Run tests**

```bash
npx vitest run server/connectors/retry.test.ts
```

Expected: PASS (7 tests)

- [ ] **Step 5: Commit**

```bash
git add server/connectors/retry.ts server/connectors/retry.test.ts
git commit -m "feat(connectors): add retry wrapper with exponential backoff"
```

---

## Task 4: DB Schema — Connector Tables

**Files:**
- Modify: `server/modules/bootstrap/schema/base-schema.ts`
- Modify: `server/modules/bootstrap/schema/task-schema-migrations.ts`

- [ ] **Step 1: Read the existing base-schema.ts to find the right insertion point**

```bash
grep -n "CREATE TABLE IF NOT EXISTS" server/modules/bootstrap/schema/base-schema.ts | tail -10
```

Note the last `CREATE TABLE` statement line number.

- [ ] **Step 2: Add connector tables to base-schema.ts**

Open `server/modules/bootstrap/schema/base-schema.ts`. After the last existing `CREATE TABLE IF NOT EXISTS` block (before the closing of `applyBaseSchema`), add:

```typescript
  // ─── CONNECTOR TABLES ──────────────────────────────────────────────────────

  db.exec(`
    CREATE TABLE IF NOT EXISTS connector_credentials (
      platform              TEXT PRIMARY KEY,
      account_handle        TEXT NOT NULL,
      access_token_enc      TEXT NOT NULL,
      refresh_token_enc     TEXT,
      expires_at            INTEGER,
      scopes_json           TEXT NOT NULL DEFAULT '[]',
      auth_mode             TEXT NOT NULL DEFAULT 'oauth',
      extra_json            TEXT,
      created_at            INTEGER NOT NULL DEFAULT (unixepoch()*1000),
      updated_at            INTEGER NOT NULL DEFAULT (unixepoch()*1000)
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS connector_oauth_states (
      state                 TEXT PRIMARY KEY,
      platform              TEXT NOT NULL,
      code_verifier         TEXT,
      expires_at            INTEGER NOT NULL,
      created_at            INTEGER NOT NULL DEFAULT (unixepoch()*1000)
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS connector_listener_state (
      platform              TEXT NOT NULL,
      event_type            TEXT NOT NULL,
      last_seen_id          TEXT,
      last_polled_at        INTEGER,
      PRIMARY KEY (platform, event_type)
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS connector_listen_config (
      platform              TEXT PRIMARY KEY,
      enable_dms            INTEGER NOT NULL DEFAULT 1,
      enable_mentions       INTEGER NOT NULL DEFAULT 1,
      enable_keywords       INTEGER NOT NULL DEFAULT 1,
      keywords_json         TEXT NOT NULL DEFAULT '[]',
      subreddits_json       TEXT NOT NULL DEFAULT '[]',
      poll_interval_ms      INTEGER NOT NULL DEFAULT 60000
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS connector_inbound_events (
      id                    TEXT NOT NULL,
      platform              TEXT NOT NULL,
      type                  TEXT NOT NULL,
      author                TEXT NOT NULL,
      content               TEXT NOT NULL,
      url                   TEXT,
      task_id               TEXT REFERENCES tasks(id),
      metadata_json         TEXT,
      received_at           INTEGER NOT NULL DEFAULT (unixepoch()*1000),
      PRIMARY KEY (platform, id)
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS connector_drafts (
      id                    TEXT PRIMARY KEY,
      task_id               TEXT REFERENCES tasks(id),
      agent_id              TEXT REFERENCES agents(id),
      platform              TEXT NOT NULL,
      content               TEXT NOT NULL,
      media_urls_json       TEXT NOT NULL DEFAULT '[]',
      reply_to_id           TEXT,
      scheduled_at          INTEGER,
      status                TEXT NOT NULL DEFAULT 'pending_approval',
      discord_message_id    TEXT,
      platform_post_id      TEXT,
      platform_post_url     TEXT,
      published_at          INTEGER,
      rejection_reason      TEXT,
      created_at            INTEGER NOT NULL DEFAULT (unixepoch()*1000),
      updated_at            INTEGER NOT NULL DEFAULT (unixepoch()*1000)
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS connector_publish_queue (
      id                    INTEGER PRIMARY KEY AUTOINCREMENT,
      draft_id              TEXT NOT NULL REFERENCES connector_drafts(id),
      platform              TEXT NOT NULL,
      scheduled_after       INTEGER NOT NULL,
      created_at            INTEGER NOT NULL DEFAULT (unixepoch()*1000)
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS connector_settings (
      platform              TEXT NOT NULL,
      key                   TEXT NOT NULL,
      value                 TEXT NOT NULL,
      PRIMARY KEY (platform, key)
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS connector_stats (
      platform              TEXT NOT NULL,
      metric                TEXT NOT NULL,
      value                 INTEGER NOT NULL DEFAULT 0,
      period_start          TEXT NOT NULL,
      updated_at            INTEGER NOT NULL DEFAULT (unixepoch()*1000),
      PRIMARY KEY (platform, metric, period_start)
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS connector_error_log (
      id                    INTEGER PRIMARY KEY AUTOINCREMENT,
      platform              TEXT NOT NULL,
      operation             TEXT NOT NULL,
      error_code            TEXT,
      error_message         TEXT NOT NULL,
      context_json          TEXT,
      attempts              INTEGER NOT NULL DEFAULT 1,
      resolved_at           INTEGER,
      created_at            INTEGER NOT NULL DEFAULT (unixepoch()*1000)
    )
  `)
```

- [ ] **Step 3: Add ALTER TABLE tasks to task-schema-migrations.ts**

Open `server/modules/bootstrap/schema/task-schema-migrations.ts`. Add at the end of `applyTaskSchemaMigrations`:

```typescript
  // Connector inbound event source tracking
  try { db.exec("ALTER TABLE tasks ADD COLUMN source TEXT") } catch { /* already exists */ }
  try { db.exec("ALTER TABLE tasks ADD COLUMN source_platform TEXT") } catch { /* already exists */ }
  try { db.exec("ALTER TABLE tasks ADD COLUMN source_event_id TEXT") } catch { /* already exists */ }
  try { db.exec("ALTER TABLE tasks ADD COLUMN source_url TEXT") } catch { /* already exists */ }
```

- [ ] **Step 4: Verify server starts without errors**

```bash
npx tsx server/index.ts &
sleep 3
curl -s http://localhost:8000/health | head -c 100
kill %1
```

Expected: server starts, `/health` returns 200

- [ ] **Step 5: Commit**

```bash
git add server/modules/bootstrap/schema/base-schema.ts server/modules/bootstrap/schema/task-schema-migrations.ts
git commit -m "feat(connectors): add connector DB tables and tasks source columns"
```

---

## Task 5: Seeds — Marketing & Growth Department + Agents

**Files:**
- Modify: `server/modules/bootstrap/schema/seeds.ts`

- [ ] **Step 1: Read seeds.ts to find the insertAgent pattern**

```bash
grep -n "insertAgent\|INSERT INTO departments\|INSERT INTO agents" server/modules/bootstrap/schema/seeds.ts | head -20
```

Note the exact `insertAgent.run()` signature — it takes `(id, name, name_ko, slug, role, provider, emoji, description)`.

- [ ] **Step 2: Add Marketing & Growth seeds**

In `server/modules/bootstrap/schema/seeds.ts`, inside the `applyDefaultSeeds` function, find the section where departments and agents are inserted. Add after the last department/agent block:

```typescript
  // Marketing & Growth (3 agents)
  try {
    const mktDeptExists = (db.prepare("SELECT COUNT(*) as c FROM departments WHERE slug = 'marketing'").get() as { c: number }).c
    if (mktDeptExists === 0) {
      db.prepare("INSERT INTO departments (id, name, slug, color, description) VALUES (?, ?, ?, ?, ?)").run(
        'marketing',
        'Marketing & Growth',
        'marketing',
        '#f59e0b',
        'Manages social media presence, monitors brand mentions, publishes content, and tracks growth metrics for LawUnbox'
      )
      insertAgent.run(randomUUID(), 'Buzz', '버즈', 'marketing', 'team_leader', 'claude', '🦁', 'Social media publisher & content creator')
      insertAgent.run(randomUUID(), 'Scout', '스카우트', 'marketing', 'senior', 'claude', '🦅', 'Brand monitor & community manager')
      insertAgent.run(randomUUID(), 'Lens', '렌즈', 'marketing', 'junior', 'claude', '📊', 'Analytics & reporting agent')
    }
  } catch {
    /* department already seeded */
  }
```

> **Note:** Check the exact `insertAgent.run()` argument order from step 1 — if the existing calls don't use `name_ko` or `description`, adjust accordingly to match the existing signature exactly.

- [ ] **Step 3: Verify seeds run clean**

```bash
npx tsx server/index.ts &
sleep 3
curl -s http://localhost:8000/api/departments | python3 -m json.tool | grep -A2 marketing
kill %1
```

Expected: `"slug": "marketing"` in department list

- [ ] **Step 4: Commit**

```bash
git add server/modules/bootstrap/schema/seeds.ts
git commit -m "feat(connectors): seed Marketing & Growth department with Buzz, Scout, Lens agents"
```

---

## Task 6: Credential Store

**Files:**
- Create: `server/connectors/credential-store.ts`
- Create: `server/connectors/credential-store.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// server/connectors/credential-store.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { createCredentialStore } from './credential-store.js'
import type { ConnectorCredentials } from './types.js'

// Use in-memory DB for tests
function makeTestDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE connector_credentials (
      platform TEXT PRIMARY KEY,
      account_handle TEXT NOT NULL,
      access_token_enc TEXT NOT NULL,
      refresh_token_enc TEXT,
      expires_at INTEGER,
      scopes_json TEXT NOT NULL DEFAULT '[]',
      auth_mode TEXT NOT NULL DEFAULT 'oauth',
      extra_json TEXT,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
    )
  `)
  return db
}

const testCreds: ConnectorCredentials = {
  accessToken: 'my-access-token',
  refreshToken: 'my-refresh-token',
  expiresAt: new Date('2027-01-01'),
  scopes: ['tweet.read', 'tweet.write'],
  accountHandle: '@testuser',
}

describe('CredentialStore', () => {
  let store: ReturnType<typeof createCredentialStore>

  beforeEach(() => {
    const db = makeTestDb()
    // Use a test encryption secret
    store = createCredentialStore(db, 'test-secret-32-chars-minimum-xyz!')
  })

  it('saves and loads credentials', () => {
    store.save('x', testCreds)
    const loaded = store.load('x')
    expect(loaded).not.toBeNull()
    expect(loaded!.accessToken).toBe('my-access-token')
    expect(loaded!.refreshToken).toBe('my-refresh-token')
    expect(loaded!.accountHandle).toBe('@testuser')
    expect(loaded!.scopes).toEqual(['tweet.read', 'tweet.write'])
  })

  it('encrypts tokens (stored value differs from plaintext)', () => {
    store.save('x', testCreds)
    const row = store['_db'].prepare('SELECT access_token_enc FROM connector_credentials WHERE platform = ?').get('x') as { access_token_enc: string }
    expect(row.access_token_enc).not.toBe('my-access-token')
    expect(row.access_token_enc).toContain('v1:')
  })

  it('returns null for missing platform', () => {
    expect(store.load('reddit')).toBeNull()
  })

  it('loadAll returns all saved platforms', () => {
    store.save('x', testCreds)
    store.save('reddit', { ...testCreds, accountHandle: '@reddituser' })
    const all = store.loadAll()
    expect(all).toHaveLength(2)
    expect(all.map(a => a.platform).sort()).toEqual(['reddit', 'x'])
  })

  it('delete removes the entry', () => {
    store.save('x', testCreds)
    store.delete('x')
    expect(store.load('x')).toBeNull()
  })

  it('updateTokens replaces access and refresh tokens', () => {
    store.save('x', testCreds)
    const newExpiry = new Date('2028-06-01')
    store.updateTokens('x', 'new-access', 'new-refresh', newExpiry)
    const loaded = store.load('x')
    expect(loaded!.accessToken).toBe('new-access')
    expect(loaded!.refreshToken).toBe('new-refresh')
    expect(loaded!.expiresAt?.getFullYear()).toBe(2028)
  })
})
```

- [ ] **Step 2: Run to verify it fails**

```bash
npx vitest run server/connectors/credential-store.test.ts
```

Expected: FAIL — `Cannot find module './credential-store.js'`

- [ ] **Step 3: Create credential-store.ts**

```typescript
// server/connectors/credential-store.ts
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import type { ConnectorCredentials, ConnectorPlatform } from './types.js'

// Same AES-256-GCM pattern as server/oauth/helpers.ts encryptSecret/decryptSecret

function encryptToken(plaintext: string, secret: string): string {
  const key = createHash('sha256').update(secret, 'utf8').digest()
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const enc = Buffer.concat([cipher.update(Buffer.from(plaintext, 'utf8')), cipher.final()])
  const tag = cipher.getAuthTag()
  return ['v1', iv.toString('base64'), tag.toString('base64'), enc.toString('base64')].join(':')
}

function decryptToken(payload: string, secret: string): string {
  const parts = payload.split(':')
  if (parts.length !== 4 || parts[0] !== 'v1') throw new Error('invalid_encrypted_payload')
  const [, ivB64, tagB64, ctB64] = parts
  const key = createHash('sha256').update(secret, 'utf8').digest()
  const iv = Buffer.from(ivB64, 'base64')
  const tag = Buffer.from(tagB64, 'base64')
  const ct = Buffer.from(ctB64, 'base64')
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8')
}

export interface CredentialStore {
  save(platform: ConnectorPlatform, creds: ConnectorCredentials): void
  load(platform: ConnectorPlatform): ConnectorCredentials | null
  loadAll(): Array<{ platform: ConnectorPlatform; credentials: ConnectorCredentials }>
  delete(platform: ConnectorPlatform): void
  updateTokens(platform: ConnectorPlatform, accessToken: string, refreshToken?: string, expiresAt?: Date): void
}

export function createCredentialStore(db: DatabaseSync, encryptionSecret: string): CredentialStore & { _db: DatabaseSync } {
  const encrypt = (t: string) => encryptToken(t, encryptionSecret)
  const decrypt = (t: string) => decryptToken(t, encryptionSecret)

  function rowToCredentials(row: Record<string, unknown>): ConnectorCredentials {
    return {
      accessToken: decrypt(row.access_token_enc as string),
      refreshToken: row.refresh_token_enc ? decrypt(row.refresh_token_enc as string) : undefined,
      expiresAt: row.expires_at ? new Date(row.expires_at as number) : undefined,
      scopes: JSON.parse((row.scopes_json as string) || '[]'),
      accountHandle: row.account_handle as string,
      extra: row.extra_json ? JSON.parse(row.extra_json as string) : undefined,
    }
  }

  return {
    _db: db,

    save(platform, creds) {
      const nowMs = Date.now()
      db.prepare(`
        INSERT INTO connector_credentials
          (platform, account_handle, access_token_enc, refresh_token_enc, expires_at, scopes_json, extra_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(platform) DO UPDATE SET
          account_handle = excluded.account_handle,
          access_token_enc = excluded.access_token_enc,
          refresh_token_enc = excluded.refresh_token_enc,
          expires_at = excluded.expires_at,
          scopes_json = excluded.scopes_json,
          extra_json = excluded.extra_json,
          updated_at = excluded.updated_at
      `).run(
        platform,
        creds.accountHandle,
        encrypt(creds.accessToken),
        creds.refreshToken ? encrypt(creds.refreshToken) : null,
        creds.expiresAt ? creds.expiresAt.getTime() : null,
        JSON.stringify(creds.scopes),
        creds.extra ? JSON.stringify(creds.extra) : null,
        nowMs,
        nowMs,
      )
    },

    load(platform) {
      const row = db.prepare('SELECT * FROM connector_credentials WHERE platform = ?').get(platform) as Record<string, unknown> | undefined
      if (!row) return null
      return rowToCredentials(row)
    },

    loadAll() {
      const rows = db.prepare('SELECT * FROM connector_credentials').all() as Record<string, unknown>[]
      return rows.map(row => ({
        platform: row.platform as ConnectorPlatform,
        credentials: rowToCredentials(row),
      }))
    },

    delete(platform) {
      db.prepare('DELETE FROM connector_credentials WHERE platform = ?').run(platform)
    },

    updateTokens(platform, accessToken, refreshToken, expiresAt) {
      db.prepare(`
        UPDATE connector_credentials
        SET access_token_enc = ?, refresh_token_enc = ?, expires_at = ?, updated_at = ?
        WHERE platform = ?
      `).run(
        encrypt(accessToken),
        refreshToken ? encrypt(refreshToken) : null,
        expiresAt ? expiresAt.getTime() : null,
        Date.now(),
        platform,
      )
    },
  }
}
```

- [ ] **Step 4: Run tests**

```bash
npx vitest run server/connectors/credential-store.test.ts
```

Expected: PASS (7 tests)

- [ ] **Step 5: Commit**

```bash
git add server/connectors/credential-store.ts server/connectors/credential-store.test.ts
git commit -m "feat(connectors): add encrypted credential store"
```

---

## Task 7: ConnectorRegistry

**Files:**
- Create: `server/connectors/registry.ts`
- Create: `server/connectors/registry.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// server/connectors/registry.test.ts
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { ConnectorRegistry } from './registry.js'
import type { IConnector, ConnectorPlatform, ConnectorCredentials, ConnectorHealth } from './types.js'

function makeStubConnector(platform: ConnectorPlatform): IConnector {
  return {
    platform,
    capabilities: ['publish'],
    connect: vi.fn().mockResolvedValue(undefined),
    disconnect: vi.fn().mockResolvedValue(undefined),
    healthCheck: vi.fn().mockResolvedValue({ status: 'healthy', lastCheckedAt: new Date() } as ConnectorHealth),
  }
}

describe('ConnectorRegistry', () => {
  let registry: ConnectorRegistry

  beforeEach(() => {
    registry = new ConnectorRegistry()
  })

  it('registers and retrieves a connector', () => {
    const connector = makeStubConnector('x')
    registry.register(connector)
    expect(registry.get('x')).toBe(connector)
  })

  it('throws when getting unregistered platform', () => {
    expect(() => registry.get('reddit')).toThrow('Connector not registered: reddit')
  })

  it('isConnected returns false before register, true after', () => {
    expect(registry.isConnected('x')).toBe(false)
    registry.register(makeStubConnector('x'))
    expect(registry.isConnected('x')).toBe(true)
  })

  it('unregister removes the connector', () => {
    registry.register(makeStubConnector('x'))
    registry.unregister('x')
    expect(registry.isConnected('x')).toBe(false)
  })

  it('getAll returns all registered connectors', () => {
    registry.register(makeStubConnector('x'))
    registry.register(makeStubConnector('reddit'))
    expect(registry.getAll()).toHaveLength(2)
  })
})
```

- [ ] **Step 2: Run to verify it fails**

```bash
npx vitest run server/connectors/registry.test.ts
```

Expected: FAIL

- [ ] **Step 3: Create registry.ts**

```typescript
// server/connectors/registry.ts
import type { IConnector, ConnectorPlatform, ConnectorCredentials } from './types.js'
import type { CredentialStore } from './credential-store.js'

export class ConnectorRegistry {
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

  /**
   * Called on server boot. Loads all saved credentials and reconnects.
   * Pass a factory function so this module doesn't import platform modules directly
   * (avoids circular deps — platform modules will import from registry).
   */
  async bootstrap(
    credentialStore: CredentialStore,
    factory: (platform: ConnectorPlatform) => IConnector,
  ): Promise<void> {
    const saved = credentialStore.loadAll()
    for (const { platform, credentials } of saved) {
      try {
        const connector = factory(platform)
        await connector.connect(credentials)
        this.register(connector)
      } catch (err) {
        console.error(`[ConnectorRegistry] Failed to reconnect ${platform}:`, err)
      }
    }
  }
}

// Singleton — imported by all connector modules
export const connectorRegistry = new ConnectorRegistry()
```

- [ ] **Step 4: Create the factory function**

Add this to `server/connectors/registry.ts` after the class (this will be updated as platform modules are created):

```typescript
/**
 * createConnector factory — maps platform string to connector instance.
 * Platform connector classes are imported lazily to avoid load-time side-effects.
 * Add new platforms here when implementing Phase 2.
 */
export function createConnector(platform: ConnectorPlatform): IConnector {
  // Imports are done at call time to avoid circular deps at module load
  switch (platform) {
    case 'google-sheets': {
      const { SheetsConnector } = require('./google-sheets/sheets-connector.js') as typeof import('./google-sheets/sheets-connector.js')
      return new SheetsConnector()
    }
    // Phase 2 platforms added here:
    // case 'x':       { const { XConnector } = require('./x/x-connector.js'); return new XConnector() }
    // case 'reddit':  { const { RedditConnector } = require('./reddit/reddit-connector.js'); return new RedditConnector() }
    default:
      throw new Error(`Unknown connector platform: ${platform}`)
  }
}
```

> **Note:** `require()` is used here for lazy loading. Update the factory as each platform module is implemented in later plan phases.

- [ ] **Step 5: Run tests**

```bash
npx vitest run server/connectors/registry.test.ts
```

Expected: PASS (5 tests)

- [ ] **Step 6: Commit**

```bash
git add server/connectors/registry.ts server/connectors/registry.test.ts
git commit -m "feat(connectors): add ConnectorRegistry singleton with bootstrap and factory"
```

---

## Task 8: Google Sheets Auth

**Files:**
- Create: `server/connectors/google-sheets/sheets-types.ts`
- Create: `server/connectors/google-sheets/sheets-auth.ts`

- [ ] **Step 1: Create sheets-types.ts**

```typescript
// server/connectors/google-sheets/sheets-types.ts

export interface ContentCalendarRow {
  rowIndex: number           // 1-based row number in the sheet (for updates)
  scheduledDate: string      // ISO date string
  platform: string
  contentBrief: string
  keywords: string
  targetAudience: string
  assignedAgent: string
  status: string
  postUrl: string
  notes: string
}

export interface ConfigRow {
  key: string
  value: string
  description: string
}

export interface LeadRow {
  dateFound: string
  platform: string
  handle: string
  discoveryContext: string
  leadScore: string
  status: string
  followUpDate: string
  assignedAgent: string
  notes: string
  outcome: string
}

export interface AnalyticsRow {
  date: string
  platform: string
  metricName: string
  value: string
  period: string
  notes: string
}

export type SheetsAuthMode = 'personal_oauth' | 'service_account'

export interface SheetsCredentialExtra {
  spreadsheetId: string
  authMode: SheetsAuthMode
  serviceAccountEmail?: string
}
```

- [ ] **Step 2: Create sheets-auth.ts**

```typescript
// server/connectors/google-sheets/sheets-auth.ts
import { google } from 'googleapis'
import type { OAuth2Client } from 'googleapis/build/src/auth/oauth2client.js'
import type { SheetsAuthMode } from './sheets-types.js'

export interface SheetsAuthConfig {
  mode: SheetsAuthMode
  // For service account:
  serviceAccountJson?: string    // raw JSON string
  // For personal OAuth:
  accessToken?: string
  refreshToken?: string
  clientId?: string
  clientSecret?: string
}

export interface SheetsAuthResult {
  auth: OAuth2Client | InstanceType<typeof google.auth.GoogleAuth>
  serviceAccountEmail?: string
}

/**
 * Build a Google auth client from the given config.
 * Service account mode is recommended for org-level access.
 */
export async function buildSheetsAuth(config: SheetsAuthConfig): Promise<SheetsAuthResult> {
  if (config.mode === 'service_account') {
    if (!config.serviceAccountJson) throw new Error('service_account_json_required')
    const keyfile = JSON.parse(config.serviceAccountJson) as { client_email: string }
    const auth = new google.auth.GoogleAuth({
      credentials: JSON.parse(config.serviceAccountJson),
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    })
    return { auth: auth as unknown as OAuth2Client, serviceAccountEmail: keyfile.client_email }
  }

  // Personal OAuth mode
  const oauth2Client = new google.auth.OAuth2(config.clientId, config.clientSecret)
  oauth2Client.setCredentials({
    access_token: config.accessToken,
    refresh_token: config.refreshToken,
  })
  return { auth: oauth2Client }
}

/**
 * Validate a service account JSON string.
 * Returns the client_email if valid, throws if not.
 */
export function validateServiceAccountJson(json: string): { clientEmail: string } {
  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new Error('invalid_json')
  }
  if (!parsed.private_key || !parsed.client_email || !parsed.type) {
    throw new Error('invalid_service_account_json: missing required fields')
  }
  if (parsed.type !== 'service_account') {
    throw new Error('invalid_service_account_json: type must be service_account')
  }
  return { clientEmail: parsed.client_email as string }
}
```

- [ ] **Step 3: Commit**

```bash
git add server/connectors/google-sheets/sheets-types.ts server/connectors/google-sheets/sheets-auth.ts
git commit -m "feat(connectors): add Google Sheets types and auth helpers"
```

---

## Task 9: SheetsReader

**Files:**
- Create: `server/connectors/google-sheets/sheets-reader.ts`
- Create: `server/connectors/google-sheets/sheets-reader.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// server/connectors/google-sheets/sheets-reader.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock the googleapis module
vi.mock('googleapis', () => {
  const mockSpreadsheets = {
    values: {
      get: vi.fn(),
    },
  }
  return {
    google: {
      sheets: vi.fn(() => ({ spreadsheets: mockSpreadsheets })),
      auth: { GoogleAuth: vi.fn(), OAuth2: vi.fn() },
    },
  }
})

import { google } from 'googleapis'
import { SheetsReader } from './sheets-reader.js'

describe('SheetsReader', () => {
  let reader: SheetsReader
  const fakeAuth = {} as Parameters<typeof SheetsReader.prototype.setAuth>[0]

  beforeEach(() => {
    reader = new SheetsReader('spreadsheet-id-123')
    reader.setAuth(fakeAuth)
    vi.clearAllMocks()
  })

  it('getConfig returns key-value map from Config tab', async () => {
    const mockGet = vi.mocked(google.sheets({} as Parameters<typeof google.sheets>[0]).spreadsheets.values.get)
    mockGet.mockResolvedValue({
      data: {
        values: [
          ['brand_voice', 'Professional yet approachable', 'Brand voice guidelines'],
          ['approved_hashtags', '#legaltech #lawtech', 'Approved hashtags'],
        ],
      },
    } as Awaited<ReturnType<typeof mockGet>>)

    const config = await reader.getConfig()
    expect(config['brand_voice']).toBe('Professional yet approachable')
    expect(config['approved_hashtags']).toBe('#legaltech #lawtech')
  })

  it('getContentCalendar returns only Pending rows', async () => {
    const mockGet = vi.mocked(google.sheets({} as Parameters<typeof google.sheets>[0]).spreadsheets.values.get)
    mockGet.mockResolvedValue({
      data: {
        values: [
          // Header row
          ['Scheduled Date', 'Platform', 'Content Brief', 'Keywords', 'Target', 'Agent', 'Status', 'Post URL', 'Notes'],
          // Pending row
          ['2026-04-01', 'x', 'Startup legal tips', 'lawunbox', 'Founders', 'Buzz', 'Pending', '', ''],
          // Published row (should be filtered out)
          ['2026-03-20', 'reddit', 'Old post', 'lawtech', 'Devs', 'Buzz', 'Published', 'https://...', ''],
        ],
      },
    } as Awaited<ReturnType<typeof mockGet>>)

    const calendar = await reader.getContentCalendar()
    expect(calendar).toHaveLength(1)
    expect(calendar[0].platform).toBe('x')
    expect(calendar[0].status).toBe('Pending')
    expect(calendar[0].rowIndex).toBe(2) // row 2 (0-indexed: header=0, first data=1, so rowIndex for sheet=2)
  })

  it('getRange returns raw rows', async () => {
    const mockGet = vi.mocked(google.sheets({} as Parameters<typeof google.sheets>[0]).spreadsheets.values.get)
    mockGet.mockResolvedValue({
      data: { values: [['a', 'b'], ['c', 'd']] },
    } as Awaited<ReturnType<typeof mockGet>>)

    const result = await reader.getRange('X Posts', 'A1:B2')
    expect(result.rows).toEqual([['a', 'b'], ['c', 'd']])
    expect(result.totalRows).toBe(2)
  })
})
```

- [ ] **Step 2: Run to verify it fails**

```bash
npx vitest run server/connectors/google-sheets/sheets-reader.test.ts
```

Expected: FAIL

- [ ] **Step 3: Create sheets-reader.ts**

```typescript
// server/connectors/google-sheets/sheets-reader.ts
import { google } from 'googleapis'
import type { ContentCalendarRow } from './sheets-types.js'
import type { ReadQuery, ReadResult } from '../types.js'

export class SheetsReader {
  private spreadsheetId: string
  private auth: Parameters<typeof google.sheets>[0]['auth'] | null = null

  constructor(spreadsheetId: string) {
    this.spreadsheetId = spreadsheetId
  }

  setAuth(auth: Parameters<typeof google.sheets>[0]['auth']): void {
    this.auth = auth
  }

  private getSheets() {
    if (!this.auth) throw new Error('SheetsReader: auth not set')
    return google.sheets({ version: 'v4', auth: this.auth as Parameters<typeof google.sheets>[0]['auth'] })
  }

  async getConfig(): Promise<Record<string, string>> {
    const sheets = this.getSheets()
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: this.spreadsheetId,
      range: 'Config!A2:B100',
    })
    const rows = res.data.values ?? []
    const config: Record<string, string> = {}
    for (const row of rows) {
      if (row[0] && row[1]) config[row[0] as string] = row[1] as string
    }
    return config
  }

  async getContentCalendar(): Promise<ContentCalendarRow[]> {
    const sheets = this.getSheets()
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: this.spreadsheetId,
      range: 'Content Calendar!A1:I200',
    })
    const all = res.data.values ?? []
    if (all.length < 2) return []

    const now = new Date()
    const cutoff = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

    const results: ContentCalendarRow[] = []
    for (let i = 1; i < all.length; i++) {
      const row = all[i] as string[]
      const [scheduledDate, platform, contentBrief, keywords, targetAudience, assignedAgent, status, postUrl, notes] = row
      if (status !== 'Pending') continue
      if (scheduledDate && scheduledDate > cutoff) continue
      results.push({
        rowIndex: i + 1, // +1 because sheets rows are 1-indexed, +1 for header
        scheduledDate: scheduledDate ?? '',
        platform: platform ?? '',
        contentBrief: contentBrief ?? '',
        keywords: keywords ?? '',
        targetAudience: targetAudience ?? '',
        assignedAgent: assignedAgent ?? '',
        status: status ?? '',
        postUrl: postUrl ?? '',
        notes: notes ?? '',
      })
    }
    return results
  }

  async getRange(tabName: string, range?: string): Promise<ReadResult> {
    const sheets = this.getSheets()
    const fullRange = range ? `'${tabName}'!${range}` : `'${tabName}'`
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: this.spreadsheetId,
      range: fullRange,
    })
    const rows = (res.data.values ?? []) as string[][]
    const headers = rows[0] ?? []
    const data = rows.slice(1)
    return { rows: data, headers, totalRows: data.length }
  }

  async read(query: ReadQuery): Promise<ReadResult> {
    return this.getRange(query.tabName, query.range)
  }
}
```

- [ ] **Step 4: Run tests**

```bash
npx vitest run server/connectors/google-sheets/sheets-reader.test.ts
```

Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add server/connectors/google-sheets/sheets-reader.ts server/connectors/google-sheets/sheets-reader.test.ts
git commit -m "feat(connectors): add SheetsReader with config, calendar, and range reads"
```

---

## Task 10: SheetsWriter

**Files:**
- Create: `server/connectors/google-sheets/sheets-writer.ts`
- Create: `server/connectors/google-sheets/sheets-writer.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// server/connectors/google-sheets/sheets-writer.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('googleapis', () => {
  const mockAppend = vi.fn().mockResolvedValue({ data: { updates: { updatedRange: 'X Posts!A2:J2', updatedRows: 1 } } })
  const mockUpdate = vi.fn().mockResolvedValue({ data: {} })
  return {
    google: {
      sheets: vi.fn(() => ({
        spreadsheets: { values: { append: mockAppend, update: mockUpdate } },
      })),
      auth: { GoogleAuth: vi.fn(), OAuth2: vi.fn() },
    },
  }
})

import { google } from 'googleapis'
import { SheetsWriter } from './sheets-writer.js'
import type { ContentDraft, PublishResult } from '../types.js'
import type { InboundEvent } from '../types.js'

describe('SheetsWriter', () => {
  let writer: SheetsWriter
  const fakeAuth = {}

  beforeEach(() => {
    vi.useFakeTimers()
    writer = new SheetsWriter('spreadsheet-id-123')
    writer.setAuth(fakeAuth as Parameters<typeof SheetsWriter.prototype.setAuth>[0])
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it('logPublishedPost queues write and flushes after 5s', async () => {
    const draft: ContentDraft = {
      id: 'draft_1', platform: 'x', agentId: 'agent_1', taskId: 'task_1',
      content: 'Hello world', metadata: {},
    }
    const result: PublishResult = {
      platformPostId: 'tweet_123', platformPostUrl: 'https://x.com/i/tweet/123',
      publishedAt: new Date(), metadata: {},
    }
    const mockAppend = vi.mocked(google.sheets({} as Parameters<typeof google.sheets>[0]).spreadsheets.values.append)

    writer.logPublishedPost(draft, result)

    // Before flush — append not yet called
    expect(mockAppend).not.toHaveBeenCalled()

    // Advance time by 5s to trigger flush
    await vi.advanceTimersByTimeAsync(5100)
    expect(mockAppend).toHaveBeenCalledOnce()
  })

  it('logInboundEvent queues write to Inbound Events tab', async () => {
    const event: InboundEvent = {
      id: 'evt_1', platform: 'x', type: 'dm', author: 'user1',
      content: 'Hello', metadata: {}, receivedAt: new Date(),
    }
    const mockAppend = vi.mocked(google.sheets({} as Parameters<typeof google.sheets>[0]).spreadsheets.values.append)

    writer.logInboundEvent(event, 'task_42')
    await vi.advanceTimersByTimeAsync(5100)

    expect(mockAppend).toHaveBeenCalledOnce()
    const callArgs = mockAppend.mock.calls[0][0] as { range: string; requestBody: { values: string[][] } }
    expect(callArgs.range).toContain('Inbound Events')
    expect(callArgs.requestBody.values[0]).toContain('task_42')
  })

  it('batches multiple writes to same tab into one API call', async () => {
    const event: InboundEvent = {
      id: 'evt_1', platform: 'x', type: 'dm', author: 'user1',
      content: 'Hello', metadata: {}, receivedAt: new Date(),
    }
    const mockAppend = vi.mocked(google.sheets({} as Parameters<typeof google.sheets>[0]).spreadsheets.values.append)

    writer.logInboundEvent(event, 'task_1')
    writer.logInboundEvent({ ...event, id: 'evt_2' }, 'task_2')
    await vi.advanceTimersByTimeAsync(5100)

    // Two rows to same tab → one API call with 2 rows
    expect(mockAppend).toHaveBeenCalledOnce()
    const callArgs = mockAppend.mock.calls[0][0] as { requestBody: { values: string[][] } }
    expect(callArgs.requestBody.values).toHaveLength(2)
  })
})
```

- [ ] **Step 2: Run to verify it fails**

```bash
npx vitest run server/connectors/google-sheets/sheets-writer.test.ts
```

Expected: FAIL

- [ ] **Step 3: Create sheets-writer.ts**

```typescript
// server/connectors/google-sheets/sheets-writer.ts
import { google } from 'googleapis'
import type { InboundEvent, ContentDraft, PublishResult, WritePayload, WriteResult } from '../types.js'
import { withRetry } from '../retry.js'

export class SheetsWriter {
  private spreadsheetId: string
  private auth: Parameters<typeof google.sheets>[0]['auth'] | null = null
  private writeQueue = new Map<string, string[][]>()
  private flushTimer: ReturnType<typeof setTimeout> | null = null

  constructor(spreadsheetId: string) {
    this.spreadsheetId = spreadsheetId
  }

  setAuth(auth: Parameters<typeof google.sheets>[0]['auth']): void {
    this.auth = auth
  }

  private getSheets() {
    if (!this.auth) throw new Error('SheetsWriter: auth not set')
    return google.sheets({ version: 'v4', auth: this.auth as Parameters<typeof google.sheets>[0]['auth'] })
  }

  private queueRow(tabName: string, row: string[]): void {
    if (!this.writeQueue.has(tabName)) this.writeQueue.set(tabName, [])
    this.writeQueue.get(tabName)!.push(row)
    this.scheduleFlush()
  }

  private scheduleFlush(): void {
    if (this.flushTimer) return
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null
      void this.flushAll()
    }, 5000)
  }

  async flushAll(): Promise<void> {
    const tabsToFlush = Array.from(this.writeQueue.keys())
    for (const tabName of tabsToFlush) {
      const rows = this.writeQueue.get(tabName)
      if (!rows || rows.length === 0) continue
      this.writeQueue.delete(tabName)
      try {
        await withRetry(
          () => this.getSheets().spreadsheets.values.append({
            spreadsheetId: this.spreadsheetId,
            range: `'${tabName}'`,
            valueInputOption: 'RAW',
            insertDataOption: 'INSERT_ROWS',
            requestBody: { values: rows },
          }),
          { maxAttempts: 3, backoffMs: 2000, backoffMultiplier: 2 },
        )
      } catch (err) {
        console.error(`[SheetsWriter] Failed to write to tab "${tabName}":`, err)
      }
    }
  }

  logPublishedPost(draft: ContentDraft, result: PublishResult): void {
    const tabName = draft.platform === 'x' ? 'X Posts' : 'Reddit Posts'
    this.queueRow(tabName, [
      new Date().toISOString(),
      draft.agentId,
      draft.taskId,
      draft.content.slice(0, 200),
      result.platformPostUrl,
      '', '', '', '', // engagement metrics — filled later by Lens
      'Published',
    ])
  }

  logInboundEvent(event: InboundEvent, taskId: string): void {
    this.queueRow('Inbound Events', [
      event.receivedAt.toISOString(),
      event.platform,
      event.type,
      `@${event.author}`,
      event.content.slice(0, 200),
      taskId,
      '',    // Assigned Agent (filled by router)
      'Open',
      '',    // Notes
    ])
  }

  logLead(event: InboundEvent, leadScore: string, notes: string): void {
    this.queueRow('Leads & Outreach', [
      new Date().toISOString(),
      event.platform,
      `@${event.author}`,
      event.content.slice(0, 150),
      leadScore,
      'New',
      '', // follow-up date
      '', // assigned agent
      notes,
      '', // outcome
    ])
  }

  async updateCalendarRowStatus(rowIndex: number, status: string, postUrl?: string): Promise<void> {
    await this.getSheets().spreadsheets.values.update({
      spreadsheetId: this.spreadsheetId,
      range: `'Content Calendar'!G${rowIndex}:H${rowIndex}`,
      valueInputOption: 'RAW',
      requestBody: { values: [[status, postUrl ?? '']] },
    })
  }

  appendRow(tabName: string, row: string[]): void {
    this.queueRow(tabName, row)
  }

  async write(payload: WritePayload): Promise<WriteResult> {
    if (payload.mode === 'append') {
      await this.getSheets().spreadsheets.values.append({
        spreadsheetId: this.spreadsheetId,
        range: `'${payload.tabName}'`,
        valueInputOption: 'RAW',
        insertDataOption: 'INSERT_ROWS',
        requestBody: { values: payload.rows },
      })
      return { rowsWritten: payload.rows.length, updatedRange: `'${payload.tabName}'` }
    }
    // update mode
    await this.getSheets().spreadsheets.values.update({
      spreadsheetId: this.spreadsheetId,
      range: `'${payload.tabName}'!${payload.rangeStart ?? 'A1'}`,
      valueInputOption: 'RAW',
      requestBody: { values: payload.rows },
    })
    return { rowsWritten: payload.rows.length, updatedRange: `'${payload.tabName}'!${payload.rangeStart ?? 'A1'}` }
  }
}
```

- [ ] **Step 4: Run tests**

```bash
npx vitest run server/connectors/google-sheets/sheets-writer.test.ts
```

Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add server/connectors/google-sheets/sheets-writer.ts server/connectors/google-sheets/sheets-writer.test.ts
git commit -m "feat(connectors): add SheetsWriter with 5s batch debounce"
```

---

## Task 11: SheetsConnector (IConnector implementation)

**Files:**
- Create: `server/connectors/google-sheets/sheets-connector.ts`

- [ ] **Step 1: Create the connector**

```typescript
// server/connectors/google-sheets/sheets-connector.ts
import { google } from 'googleapis'
import type {
  IConnector, ConnectorPlatform, ConnectorCapability,
  ConnectorCredentials, ConnectorHealth,
  ReadQuery, ReadResult, WritePayload, WriteResult,
} from '../types.js'
import { buildSheetsAuth } from './sheets-auth.js'
import { SheetsReader } from './sheets-reader.js'
import { SheetsWriter } from './sheets-writer.js'
import type { SheetsCredentialExtra } from './sheets-types.js'

export class SheetsConnector implements IConnector {
  readonly platform: ConnectorPlatform = 'google-sheets'
  readonly capabilities: ConnectorCapability[] = ['read', 'write']

  private reader: SheetsReader | null = null
  private writer: SheetsWriter | null = null
  private spreadsheetId: string | null = null
  private connected = false

  async connect(credentials: ConnectorCredentials): Promise<void> {
    const extra = credentials.extra as SheetsCredentialExtra | undefined
    if (!extra?.spreadsheetId) throw new Error('google-sheets: spreadsheetId required in credentials.extra')

    this.spreadsheetId = extra.spreadsheetId
    const authMode = extra.authMode ?? 'service_account'
    const serviceAccountJson = extra.serviceAccountEmail
      ? undefined
      : credentials.accessToken  // For service account, accessToken stores the JSON string

    const { auth } = await buildSheetsAuth({
      mode: authMode,
      serviceAccountJson: authMode === 'service_account' ? credentials.accessToken : undefined,
      accessToken: authMode === 'personal_oauth' ? credentials.accessToken : undefined,
      refreshToken: credentials.refreshToken,
    })

    this.reader = new SheetsReader(this.spreadsheetId)
    this.reader.setAuth(auth as Parameters<typeof SheetsReader.prototype.setAuth>[0])

    this.writer = new SheetsWriter(this.spreadsheetId)
    this.writer.setAuth(auth as Parameters<typeof SheetsWriter.prototype.setAuth>[0])

    this.connected = true
  }

  async disconnect(): Promise<void> {
    if (this.writer) await this.writer.flushAll()
    this.reader = null
    this.writer = null
    this.spreadsheetId = null
    this.connected = false
  }

  async healthCheck(): Promise<ConnectorHealth> {
    if (!this.connected || !this.reader) {
      return { status: 'error', errorMessage: 'not connected', lastCheckedAt: new Date() }
    }
    try {
      await this.reader.getRange('Config', 'A1:B1')
      return { status: 'healthy', lastCheckedAt: new Date() }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      const status = msg.includes('401') || msg.includes('403') ? 'auth_expired' : 'error'
      return { status, errorMessage: msg, lastCheckedAt: new Date() }
    }
  }

  async read(query: ReadQuery): Promise<ReadResult> {
    if (!this.reader) throw new Error('google-sheets: not connected')
    return this.reader.read(query)
  }

  async write(payload: WritePayload): Promise<WriteResult> {
    if (!this.writer) throw new Error('google-sheets: not connected')
    return this.writer.write(payload)
  }

  /** Expose reader and writer for direct use by crons and agent tools */
  getReader(): SheetsReader {
    if (!this.reader) throw new Error('google-sheets: not connected')
    return this.reader
  }

  getWriter(): SheetsWriter {
    if (!this.writer) throw new Error('google-sheets: not connected')
    return this.writer
  }
}
```

- [ ] **Step 2: Update registry factory to include google-sheets**

In `server/connectors/registry.ts`, the `case 'google-sheets'` is already defined. Verify it compiles:

```bash
npx tsc --noEmit -p tsconfig.node.json 2>&1 | grep connectors | head -20
```

Expected: no errors in connector files (or only "module not found" for not-yet-created platform files)

- [ ] **Step 3: Commit**

```bash
git add server/connectors/google-sheets/sheets-connector.ts
git commit -m "feat(connectors): add SheetsConnector IConnector implementation"
```

---

## Task 12: Calendar Cron

**Files:**
- Create: `server/connectors/google-sheets/calendar-cron.ts`

- [ ] **Step 1: Create calendar-cron.ts**

```typescript
// server/connectors/google-sheets/calendar-cron.ts
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { connectorRegistry } from '../registry.js'
import type { SheetsConnector } from './sheets-connector.js'

const CALENDAR_POLL_INTERVAL_MS = 60 * 60 * 1000  // 1 hour

export interface CalendarCronDeps {
  db: DatabaseSync
  broadcast: (type: string, payload: unknown) => void
  getMarketingDeptId: () => string | null
  getBuzzAgentId: () => string | null
}

export function startCalendarCron(deps: CalendarCronDeps): void {
  const run = async () => {
    if (!connectorRegistry.isConnected('google-sheets')) return

    const sheets = connectorRegistry.get('google-sheets') as SheetsConnector
    let calendarItems: Awaited<ReturnType<ReturnType<SheetsConnector['getReader']>['getContentCalendar']>>
    try {
      calendarItems = await sheets.getReader().getContentCalendar()
    } catch (err) {
      console.error('[CalendarCron] Failed to read content calendar:', err)
      return
    }

    const deptId = deps.getMarketingDeptId()
    const buzzId = deps.getBuzzAgentId()
    if (!deptId || !buzzId) return

    for (const item of calendarItems) {
      try {
        const taskId = randomUUID()
        const nowMs = Date.now()
        deps.db.prepare(`
          INSERT INTO tasks (id, title, description, department_id, assigned_agent_id, status, task_type,
            workflow_pack_key, source, source_platform, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          taskId,
          `Scheduled content: ${item.contentBrief.slice(0, 60)}`,
          [
            `Platform: ${item.platform}`,
            `Brief: ${item.contentBrief}`,
            `Keywords: ${item.keywords}`,
            `Target: ${item.targetAudience}`,
            `Scheduled for: ${item.scheduledDate}`,
          ].join('\n'),
          deptId,
          buzzId,
          'inbox',
          'general',
          'development',   // default workflow pack key
          'connector',
          item.platform,
          nowMs,
          nowMs,
        )

        await sheets.getWriter().updateCalendarRowStatus(item.rowIndex, 'In Progress')
        deps.broadcast('task_update', deps.db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId))
        deps.broadcast('calendar_task_created', { taskId, calendarRowId: item.rowIndex })
      } catch (err) {
        console.error(`[CalendarCron] Failed to create task for calendar row ${item.rowIndex}:`, err)
      }
    }
  }

  // Run immediately, then every hour
  void run()
  setInterval(() => void run(), CALENDAR_POLL_INTERVAL_MS)
}
```

- [ ] **Step 2: Commit**

```bash
git add server/connectors/google-sheets/calendar-cron.ts
git commit -m "feat(connectors): add content calendar cron — auto-creates tasks from Google Sheet"
```

---

## Task 13: Wire Everything into Lifecycle

**Files:**
- Modify: `server/modules/lifecycle.ts`
- Create: `server/connectors/index.ts` (barrel export)

- [ ] **Step 1: Read lifecycle.ts to find where to add bootstrap**

```bash
grep -n "startDiscordReceiver\|setInterval\|startTelegram" server/modules/lifecycle.ts | head -10
```

Note the line where `startDiscordReceiver` is called.

- [ ] **Step 2: Create barrel export**

```typescript
// server/connectors/index.ts
export { connectorRegistry, createConnector } from './registry.js'
export { createCredentialStore } from './credential-store.js'
export { withRetry } from './retry.js'
export type * from './types.js'
```

- [ ] **Step 3: Add connector bootstrap to lifecycle.ts**

In `server/modules/lifecycle.ts`, after the existing imports, add:

```typescript
import { connectorRegistry, createConnector } from '../connectors/index.js'
import { createCredentialStore } from '../connectors/credential-store.js'
import { startCalendarCron } from '../connectors/google-sheets/calendar-cron.js'
```

Inside `startLifecycle(ctx)`, after `startDiscordReceiver` and `startTelegramReceiver` calls, add:

```typescript
  // ── Connector bootstrap ──────────────────────────────────────────────────
  const encryptionSecret = process.env.OAUTH_ENCRYPTION_SECRET ?? process.env.SESSION_SECRET ?? ''
  const credentialStore = createCredentialStore(ctx.db, encryptionSecret)
  void connectorRegistry.bootstrap(credentialStore, createConnector).then(() => {
    console.log('[Connectors] Bootstrap complete —', connectorRegistry.getAll().length, 'connector(s) active')
  }).catch(err => {
    console.error('[Connectors] Bootstrap error:', err)
  })

  // Content calendar cron (runs every hour, picks up pending sheet items)
  const mktDept = ctx.db.prepare("SELECT id FROM departments WHERE slug = 'marketing'").get() as { id: string } | undefined
  const buzzAgent = ctx.db.prepare("SELECT id FROM agents WHERE name = 'Buzz'").get() as { id: string } | undefined
  startCalendarCron({
    db: ctx.db,
    broadcast: ctx.broadcast ?? (() => {}),
    getMarketingDeptId: () => mktDept?.id ?? null,
    getBuzzAgentId: () => buzzAgent?.id ?? null,
  })
```

> **Note:** `ctx.broadcast` — check if `broadcast` is already on `RuntimeContext`. If not, find the `broadcast` function in `startLifecycle`'s scope (it's created inside `startLifecycle`) and pass it directly.

- [ ] **Step 4: Verify server starts without errors**

```bash
npx tsx server/index.ts &
sleep 4
curl -s http://localhost:8000/api/departments | python3 -m json.tool | grep -c '"slug"'
kill %1
```

Expected: at least 7 departments (6 existing + marketing)

- [ ] **Step 5: Commit**

```bash
git add server/connectors/index.ts server/modules/lifecycle.ts
git commit -m "feat(connectors): wire ConnectorRegistry bootstrap and calendar cron into server lifecycle"
```

---

## Phase 1 Verification

- [ ] **Run all Phase 1 tests**

```bash
npx vitest run server/connectors/
```

Expected output:
```
✓ server/connectors/types.test.ts (4 tests)
✓ server/connectors/retry.test.ts (7 tests)
✓ server/connectors/registry.test.ts (5 tests)
✓ server/connectors/credential-store.test.ts (7 tests)
✓ server/connectors/google-sheets/sheets-reader.test.ts (3 tests)
✓ server/connectors/google-sheets/sheets-writer.test.ts (3 tests)

Test Files  6 passed
Tests      29 passed
```

- [ ] **Full server smoke test**

```bash
npx tsx server/index.ts &
sleep 4
curl -s http://localhost:8000/api/departments | python3 -m json.tool | grep '"Marketing'
kill %1
```

Expected: `"Marketing & Growth"` in output

- [ ] **Final Phase 1 commit**

```bash
git add -A
git commit -m "feat(connectors): Phase 1 complete — foundation, Google Sheets connector, credential store, DB schema, seeds"
```
