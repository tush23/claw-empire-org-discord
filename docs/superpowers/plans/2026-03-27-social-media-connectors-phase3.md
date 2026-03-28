# Social Media Connectors — Phase 3: API Routes, Agent Tools & Frontend

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement all `/api/connectors/*` REST routes, agent tools (`buildConnectorTools`), and the full frontend (ConnectorsPanel, ConnectorCard, DraftApprovalQueue, ConnectorMonitor, navigation).

**Prerequisite:** Phase 1 and Phase 2 plans complete.

**Architecture:** Routes follow existing Express pattern (`app.get/post/patch/delete`). Frontend uses React hooks + WebSocket (no Redux/Zustand — match existing pattern in `src/components/settings/`). All connector UI lives under a new `/connectors` route added to the sidebar in `App.tsx`.

**Tech Stack:** TypeScript, Express 5, React 19, TailwindCSS, vitest

---

## File Map

### Created (Phase 3)
- `server/modules/routes/connectors.ts` — All `/api/connectors/*` routes
- `server/connectors/agent-tools.ts` — `buildConnectorTools(agentId)` factory
- `src/components/ConnectorsPanel.tsx` — Top-level panel (tab switcher)
- `src/components/ConnectorCard.tsx` — Per-platform auth + listener config card
- `src/components/DraftApprovalQueue.tsx` — Review/approve/reject drafts
- `src/components/ConnectorMonitor.tsx` — Live inbound event feed
- `src/api/connectors.ts` — Frontend API client functions

### Modified (Phase 3)
- `server/modules/routes.ts` — Register connectors routes
- `server/types/runtime-context.ts` — Add connectors to RuntimeContext (if needed)
- `src/App.tsx` — Add Connectors to sidebar nav + routes
- `src/hooks/useWebSocket.ts` — Handle new WS event types (connector_event, draft_created, etc.)

---

## Task 23: API Routes — Auth & Credential Endpoints

**Files:**
- Create: `server/modules/routes/connectors.ts` (partial — auth section)

- [ ] **Step 1: Read routes.ts to understand how to register a new route file**

```bash
cat server/modules/routes.ts
```

Note: Find where route modules are imported and the `registerApiRoutes(ctx)` pattern.

- [ ] **Step 2: Create connectors.ts with auth routes**

```typescript
// server/modules/routes/connectors.ts
import { randomBytes } from 'node:crypto'
import type { Express } from 'express'
import type { DatabaseSync } from 'node:sqlite'
import { connectorRegistry, createConnector } from '../../connectors/index.js'
import { createCredentialStore } from '../../connectors/credential-store.js'
import { buildXAuthUrl, exchangeXCode, generatePKCE } from '../../connectors/x/x-auth.js'
import { buildRedditAuthUrl, exchangeRedditCode } from '../../connectors/reddit/reddit-auth.js'
import { validateServiceAccountJson } from '../../connectors/google-sheets/sheets-auth.js'
import type { ConnectorPlatform, ListenConfig } from '../../connectors/types.js'

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000  // 10 minutes

// These are set via env vars or pulled from existing settings
function getClientCredentials(platform: ConnectorPlatform): { clientId: string; clientSecret: string } {
  switch (platform) {
    case 'x':
      return {
        clientId: process.env.X_CLIENT_ID ?? '',
        clientSecret: process.env.X_CLIENT_SECRET ?? '',
      }
    case 'reddit':
      return {
        clientId: process.env.REDDIT_CLIENT_ID ?? '',
        clientSecret: process.env.REDDIT_CLIENT_SECRET ?? '',
      }
    default:
      throw new Error(`No OAuth credentials configured for platform: ${platform}`)
  }
}

function getRedirectUri(platform: ConnectorPlatform, baseUrl: string): string {
  return `${baseUrl}/api/connectors/${platform}/auth/callback`
}

export function registerConnectorRoutes(app: Express, db: DatabaseSync, broadcast: (type: string, payload: unknown) => void): void {
  const encryptionSecret = process.env.OAUTH_ENCRYPTION_SECRET ?? process.env.SESSION_SECRET ?? ''
  const credentialStore = createCredentialStore(db, encryptionSecret)

  // ─── LIST ALL CONNECTORS ────────────────────────────────────────────────────
  app.get('/api/connectors', (_req, res) => {
    const platforms: ConnectorPlatform[] = ['x', 'reddit', 'google-sheets']
    const result = platforms.map(platform => {
      if (!connectorRegistry.isConnected(platform)) {
        return { platform, status: 'disconnected', accountHandle: null, capabilities: [] }
      }
      const connector = connectorRegistry.get(platform)
      return {
        platform,
        status: 'connected',
        capabilities: connector.capabilities,
      }
    })
    res.json(result)
  })

  // ─── SINGLE CONNECTOR STATUS ────────────────────────────────────────────────
  app.get('/api/connectors/:platform/status', async (req, res) => {
    const { platform } = req.params as { platform: ConnectorPlatform }
    if (!connectorRegistry.isConnected(platform)) {
      return res.json({ platform, status: 'disconnected' })
    }
    try {
      const health = await connectorRegistry.get(platform).healthCheck()
      res.json({ platform, ...health })
    } catch (err) {
      res.status(500).json({ error: String(err) })
    }
  })

  // ─── BEGIN OAUTH FLOW ───────────────────────────────────────────────────────
  app.post('/api/connectors/:platform/auth/start', async (req, res) => {
    const { platform } = req.params as { platform: ConnectorPlatform }
    const baseUrl = `${req.protocol}://${req.get('host')}`
    const state = randomBytes(16).toString('hex')
    const expiresAt = Date.now() + OAUTH_STATE_TTL_MS

    try {
      let authUrl: string

      if (platform === 'x') {
        const { verifier, challenge } = await generatePKCE()
        db.prepare(`
          INSERT INTO connector_oauth_states (state, platform, code_verifier, expires_at)
          VALUES (?, ?, ?, ?)
        `).run(state, platform, verifier, expiresAt)
        const { clientId } = getClientCredentials('x')
        authUrl = buildXAuthUrl({ clientId, redirectUri: getRedirectUri('x', baseUrl), state, challenge })
      } else if (platform === 'reddit') {
        db.prepare(`
          INSERT INTO connector_oauth_states (state, platform, expires_at)
          VALUES (?, ?, ?)
        `).run(state, platform, expiresAt)
        const { clientId } = getClientCredentials('reddit')
        authUrl = buildRedditAuthUrl({ clientId, redirectUri: getRedirectUri('reddit', baseUrl), state })
      } else {
        return res.status(400).json({ error: 'Use /auth/service-account for google-sheets' })
      }

      res.json({ authUrl })
    } catch (err) {
      res.status(500).json({ error: String(err) })
    }
  })

  // ─── OAUTH CALLBACK ─────────────────────────────────────────────────────────
  app.get('/api/connectors/:platform/auth/callback', async (req, res) => {
    const { platform } = req.params as { platform: ConnectorPlatform }
    const { code, state } = req.query as { code?: string; state?: string }
    if (!code || !state) return res.status(400).json({ error: 'missing_code_or_state' })

    const storedState = db.prepare(`
      SELECT * FROM connector_oauth_states WHERE state = ? AND platform = ? AND expires_at > ?
    `).get(state, platform, Date.now()) as { state: string; code_verifier?: string } | undefined

    if (!storedState) return res.status(400).json({ error: 'invalid_or_expired_state' })
    db.prepare('DELETE FROM connector_oauth_states WHERE state = ?').run(state)

    const baseUrl = `${req.protocol}://${req.get('host')}`
    try {
      let credentials: { accessToken: string; refreshToken: string; expiresAt: Date; scopes: string[] }
      let accountHandle = ''

      if (platform === 'x') {
        const { clientId, clientSecret } = getClientCredentials('x')
        const tokens = await exchangeXCode({
          code, verifier: storedState.code_verifier ?? '',
          clientId, clientSecret, redirectUri: getRedirectUri('x', baseUrl),
        })
        credentials = tokens
        // Fetch account handle
        const userRes = await fetch('https://api.twitter.com/2/users/me', {
          headers: { Authorization: `Bearer ${tokens.accessToken}` },
        })
        if (userRes.ok) {
          const userData = await userRes.json() as { data: { username: string } }
          accountHandle = `@${userData.data.username}`
        }
      } else if (platform === 'reddit') {
        const { clientId, clientSecret } = getClientCredentials('reddit')
        const tokens = await exchangeRedditCode({
          code, clientId, clientSecret, redirectUri: getRedirectUri('reddit', baseUrl),
        })
        credentials = tokens
        // Fetch Reddit username
        const meRes = await fetch('https://oauth.reddit.com/api/v1/me', {
          headers: { Authorization: `Bearer ${tokens.accessToken}`, 'User-Agent': 'Claw-Empire/1.0' },
        })
        if (meRes.ok) {
          const meData = await meRes.json() as { name: string }
          accountHandle = `u/${meData.name}`
        }
      } else {
        return res.status(400).json({ error: 'unexpected_platform_in_callback' })
      }

      credentialStore.save(platform, { ...credentials, accountHandle, scopes: credentials.scopes })

      const connector = createConnector(platform)
      await connector.connect({ ...credentials, accountHandle, scopes: credentials.scopes })
      connectorRegistry.register(connector)

      // Start listening with saved config (or defaults)
      const savedConfig = db.prepare('SELECT * FROM connector_listen_config WHERE platform = ?').get(platform) as Record<string, unknown> | undefined
      const listenConfig: ListenConfig = {
        enableDMs: savedConfig ? Boolean(savedConfig.enable_dms) : true,
        enableMentions: savedConfig ? Boolean(savedConfig.enable_mentions) : true,
        enableKeywords: savedConfig ? Boolean(savedConfig.enable_keywords) : true,
        keywords: savedConfig ? JSON.parse(savedConfig.keywords_json as string) : [],
        subreddits: savedConfig ? JSON.parse(savedConfig.subreddits_json as string ?? '[]') : [],
        pollIntervalMs: savedConfig ? (savedConfig.poll_interval_ms as number) : 60000,
      }
      if (connector.startListening) await connector.startListening(listenConfig)

      broadcast('connector_status', { platform, status: 'connected', accountHandle })

      // Close popup by redirecting to a page that auto-closes
      res.send('<script>window.opener?.postMessage({type:"connector_connected",platform:"' + platform + '"},"*");window.close();</script>')
    } catch (err) {
      res.status(500).json({ error: String(err) })
    }
  })

  // ─── SERVICE ACCOUNT (Google Sheets) ────────────────────────────────────────
  app.post('/api/connectors/google-sheets/auth/service-account', async (req, res) => {
    const { serviceAccountJson, spreadsheetId } = req.body as { serviceAccountJson: string; spreadsheetId: string }
    if (!serviceAccountJson || !spreadsheetId) {
      return res.status(400).json({ error: 'serviceAccountJson and spreadsheetId required' })
    }
    try {
      const { clientEmail } = validateServiceAccountJson(serviceAccountJson)

      const credentials = {
        accessToken: serviceAccountJson,  // Store JSON as accessToken for service account
        scopes: ['https://www.googleapis.com/auth/spreadsheets'],
        accountHandle: clientEmail,
        extra: { spreadsheetId, authMode: 'service_account' as const, serviceAccountEmail: clientEmail },
      }

      credentialStore.save('google-sheets', credentials)

      const connector = createConnector('google-sheets')
      await connector.connect(credentials)
      connectorRegistry.register(connector)

      broadcast('connector_status', { platform: 'google-sheets', status: 'connected', accountHandle: clientEmail })

      res.json({ success: true, clientEmail })
    } catch (err) {
      res.status(400).json({ error: String(err) })
    }
  })

  // ─── SET WORKBOOK ────────────────────────────────────────────────────────────
  app.post('/api/connectors/google-sheets/workbook', async (req, res) => {
    const { url } = req.body as { url: string }
    if (!url) return res.status(400).json({ error: 'url required' })

    // Extract spreadsheetId from URL: https://docs.google.com/spreadsheets/d/{id}/edit
    const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/)
    if (!match) return res.status(400).json({ error: 'invalid_google_sheets_url' })
    const spreadsheetId = match[1]

    db.prepare(`
      INSERT INTO connector_settings (platform, key, value) VALUES ('google-sheets', 'spreadsheetId', ?)
      ON CONFLICT(platform, key) DO UPDATE SET value = excluded.value
    `).run(spreadsheetId)

    res.json({ spreadsheetId })
  })

  // ─── DISCONNECT ──────────────────────────────────────────────────────────────
  app.post('/api/connectors/:platform/disconnect', async (req, res) => {
    const { platform } = req.params as { platform: ConnectorPlatform }
    if (connectorRegistry.isConnected(platform)) {
      await connectorRegistry.get(platform).disconnect()
      connectorRegistry.unregister(platform)
    }
    credentialStore.delete(platform)
    broadcast('connector_status', { platform, status: 'disconnected' })
    res.json({ success: true })
  })

  // ─── TEST CONNECTION ─────────────────────────────────────────────────────────
  app.post('/api/connectors/:platform/test', async (req, res) => {
    const { platform } = req.params as { platform: ConnectorPlatform }
    if (!connectorRegistry.isConnected(platform)) {
      return res.json({ status: 'disconnected' })
    }
    try {
      const health = await connectorRegistry.get(platform).healthCheck()
      res.json(health)
    } catch (err) {
      res.status(500).json({ error: String(err) })
    }
  })

  // ─── LISTEN CONFIG ───────────────────────────────────────────────────────────
  app.get('/api/connectors/:platform/listen-config', (req, res) => {
    const { platform } = req.params as { platform: ConnectorPlatform }
    const row = db.prepare('SELECT * FROM connector_listen_config WHERE platform = ?').get(platform) as Record<string, unknown> | undefined
    if (!row) {
      return res.json({ platform, enableDMs: true, enableMentions: true, enableKeywords: true, keywords: [], subreddits: [], pollIntervalMs: 60000 })
    }
    res.json({
      platform,
      enableDMs: Boolean(row.enable_dms),
      enableMentions: Boolean(row.enable_mentions),
      enableKeywords: Boolean(row.enable_keywords),
      keywords: JSON.parse(row.keywords_json as string),
      subreddits: JSON.parse(row.subreddits_json as string),
      pollIntervalMs: row.poll_interval_ms,
    })
  })

  app.put('/api/connectors/:platform/listen-config', async (req, res) => {
    const { platform } = req.params as { platform: ConnectorPlatform }
    const body = req.body as Partial<ListenConfig>

    db.prepare(`
      INSERT INTO connector_listen_config (platform, enable_dms, enable_mentions, enable_keywords, keywords_json, subreddits_json, poll_interval_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(platform) DO UPDATE SET
        enable_dms = excluded.enable_dms,
        enable_mentions = excluded.enable_mentions,
        enable_keywords = excluded.enable_keywords,
        keywords_json = excluded.keywords_json,
        subreddits_json = excluded.subreddits_json,
        poll_interval_ms = excluded.poll_interval_ms
    `).run(
      platform,
      body.enableDMs !== undefined ? (body.enableDMs ? 1 : 0) : 1,
      body.enableMentions !== undefined ? (body.enableMentions ? 1 : 0) : 1,
      body.enableKeywords !== undefined ? (body.enableKeywords ? 1 : 0) : 1,
      JSON.stringify(body.keywords ?? []),
      JSON.stringify(body.subreddits ?? []),
      body.pollIntervalMs ?? 60000,
    )

    // Restart listener with new config
    if (connectorRegistry.isConnected(platform)) {
      const connector = connectorRegistry.get(platform)
      if (connector.stopListening) await connector.stopListening()
      const newConfig = body as ListenConfig
      if (connector.startListening) await connector.startListening(newConfig)
    }

    res.json({ success: true })
  })

  // ─── DRAFTS ──────────────────────────────────────────────────────────────────
  app.get('/api/connectors/drafts', (req, res) => {
    const { status, platform, limit = '50', offset = '0' } = req.query as Record<string, string>
    let sql = 'SELECT * FROM connector_drafts WHERE 1=1'
    const params: unknown[] = []
    if (status) { sql += ' AND status = ?'; params.push(status) }
    if (platform) { sql += ' AND platform = ?'; params.push(platform) }
    sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?'
    params.push(Number(limit), Number(offset))
    const drafts = db.prepare(sql).all(...params)
    res.json(drafts)
  })

  app.get('/api/connectors/drafts/:id', (req, res) => {
    const draft = db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(req.params.id)
    if (!draft) return res.status(404).json({ error: 'not_found' })
    res.json(draft)
  })

  app.post('/api/connectors/drafts', async (req, res) => {
    // Agents call this via tool; CEO can also call manually
    // ApprovalFlow.createDraft is wired in lifecycle — expose via a module-level instance
    // For now, directly insert:
    const { platform, content, taskId, agentId, replyTo, scheduledAt } = req.body as {
      platform: ConnectorPlatform; content: string; taskId: string; agentId: string;
      replyTo?: string; scheduledAt?: string
    }
    if (!platform || !content) return res.status(400).json({ error: 'platform and content required' })

    const { randomUUID } = await import('node:crypto')
    const id = randomUUID()
    const nowMs = Date.now()
    db.prepare(`
      INSERT INTO connector_drafts (id, task_id, agent_id, platform, content, reply_to_id, scheduled_at, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending_approval', ?, ?)
    `).run(id, taskId ?? null, agentId ?? null, platform, content, replyTo ?? null, scheduledAt ? new Date(scheduledAt).getTime() : null, nowMs, nowMs)

    const draft = db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(id)
    broadcast('draft_created', { draft })
    res.status(201).json(draft)
  })

  app.patch('/api/connectors/drafts/:id', (req, res) => {
    const { content, scheduledAt } = req.body as { content?: string; scheduledAt?: string }
    const existing = db.prepare("SELECT * FROM connector_drafts WHERE id = ? AND status = 'pending_approval'").get(req.params.id)
    if (!existing) return res.status(404).json({ error: 'draft_not_found_or_not_editable' })
    if (content) db.prepare('UPDATE connector_drafts SET content = ?, updated_at = ? WHERE id = ?').run(content, Date.now(), req.params.id)
    if (scheduledAt) db.prepare('UPDATE connector_drafts SET scheduled_at = ?, updated_at = ? WHERE id = ?').run(new Date(scheduledAt).getTime(), Date.now(), req.params.id)
    res.json(db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(req.params.id))
  })

  app.post('/api/connectors/drafts/:id/approve', async (req, res) => {
    // ApprovalFlow.approve — use the singleton wired in lifecycle
    // For now, implement inline:
    const nowMs = Date.now()
    const changes = (db.prepare(`
      UPDATE connector_drafts SET status = 'approved', updated_at = ?
      WHERE id = ? AND status = 'pending_approval'
    `).run(nowMs, req.params.id) as { changes: number }).changes

    if (changes === 0) return res.json({ success: true, message: 'already_actioned' })

    const row = db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(req.params.id) as Record<string, unknown>
    if (!row) return res.status(404).json({ error: 'not_found' })

    // Publish immediately if no scheduled time
    if (!row.scheduled_at) {
      try {
        const connector = connectorRegistry.get(row.platform as ConnectorPlatform)
        if (!connector.publish) throw new Error('connector does not support publishing')
        const draft = {
          id: row.id as string,
          platform: row.platform as ConnectorPlatform,
          agentId: row.agent_id as string ?? '',
          taskId: row.task_id as string ?? '',
          content: row.content as string,
          metadata: {},
        }
        const result = await connector.publish(draft)
        db.prepare(`
          UPDATE connector_drafts SET status = 'published', platform_post_id = ?, platform_post_url = ?, published_at = ?, updated_at = ?
          WHERE id = ?
        `).run(result.platformPostId, result.platformPostUrl, nowMs, nowMs, row.id)
        if (row.task_id) {
          db.prepare("UPDATE tasks SET status = 'done', result = ?, completed_at = ?, updated_at = ? WHERE id = ?")
            .run(`Published: ${result.platformPostUrl}`, nowMs, nowMs, row.task_id)
        }
        broadcast('draft_published', { draft: db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(row.id), result })
        return res.json({ success: true, publishedUrl: result.platformPostUrl })
      } catch (err) {
        db.prepare("UPDATE connector_drafts SET status = 'failed', updated_at = ? WHERE id = ?").run(nowMs, row.id)
        broadcast('draft_failed', { draftId: row.id, platform: row.platform, errorMessage: String(err) })
        return res.status(500).json({ error: String(err) })
      }
    }

    res.json({ success: true, scheduled: true })
  })

  app.post('/api/connectors/drafts/:id/reject', (req, res) => {
    const { reason = '' } = req.body as { reason?: string }
    const draft = db.prepare("SELECT * FROM connector_drafts WHERE id = ? AND status = 'pending_approval'").get(req.params.id) as Record<string, unknown> | undefined
    if (!draft) return res.status(404).json({ error: 'draft_not_found_or_not_pending' })
    db.prepare("UPDATE connector_drafts SET status = 'rejected', rejection_reason = ?, updated_at = ? WHERE id = ?").run(reason, Date.now(), req.params.id)
    broadcast('draft_rejected', { draftId: req.params.id, reason })
    res.json({ success: true })
  })

  app.delete('/api/connectors/drafts/:id', (req, res) => {
    const draft = db.prepare("SELECT id, status FROM connector_drafts WHERE id = ?").get(req.params.id) as { status: string } | undefined
    if (!draft) return res.status(404).json({ error: 'not_found' })
    if (!['pending_approval', 'rejected', 'failed'].includes(draft.status)) {
      return res.status(400).json({ error: 'can_only_delete_pending_rejected_or_failed' })
    }
    db.prepare('DELETE FROM connector_drafts WHERE id = ?').run(req.params.id)
    res.json({ success: true })
  })

  // ─── INBOUND EVENTS ──────────────────────────────────────────────────────────
  app.get('/api/connectors/events', (req, res) => {
    const { platform, type, limit = '50', offset = '0' } = req.query as Record<string, string>
    let sql = 'SELECT * FROM connector_inbound_events WHERE 1=1'
    const params: unknown[] = []
    if (platform) { sql += ' AND platform = ?'; params.push(platform) }
    if (type) { sql += ' AND type = ?'; params.push(type) }
    sql += ' ORDER BY received_at DESC LIMIT ? OFFSET ?'
    params.push(Number(limit), Number(offset))
    res.json(db.prepare(sql).all(...params))
  })

  app.get('/api/connectors/events/:id', (req, res) => {
    const event = db.prepare('SELECT * FROM connector_inbound_events WHERE id = ?').get(req.params.id)
    if (!event) return res.status(404).json({ error: 'not_found' })
    res.json(event)
  })

  // ─── GOOGLE SHEETS DATA ──────────────────────────────────────────────────────
  app.get('/api/connectors/google-sheets/tabs', async (_req, res) => {
    if (!connectorRegistry.isConnected('google-sheets')) {
      return res.status(400).json({ error: 'google-sheets not connected' })
    }
    try {
      // Use reader to get a list of tabs
      const connector = connectorRegistry.get('google-sheets') as import('../../connectors/google-sheets/sheets-connector.js').SheetsConnector
      const config = await connector.getReader().getConfig()
      res.json({ tabs: Object.keys(config) })
    } catch (err) {
      res.status(500).json({ error: String(err) })
    }
  })

  app.get('/api/connectors/google-sheets/read', async (req, res) => {
    if (!connectorRegistry.isConnected('google-sheets')) {
      return res.status(400).json({ error: 'google-sheets not connected' })
    }
    const { tab, range } = req.query as { tab: string; range?: string }
    if (!tab) return res.status(400).json({ error: 'tab required' })
    try {
      const connector = connectorRegistry.get('google-sheets') as import('../../connectors/google-sheets/sheets-connector.js').SheetsConnector
      const result = await connector.getReader().getRange(tab, range)
      res.json(result)
    } catch (err) {
      res.status(500).json({ error: String(err) })
    }
  })

  app.post('/api/connectors/google-sheets/write', async (req, res) => {
    if (!connectorRegistry.isConnected('google-sheets')) {
      return res.status(400).json({ error: 'google-sheets not connected' })
    }
    const { tabName, rows, mode, rangeStart } = req.body as { tabName: string; rows: string[][]; mode: 'append' | 'update'; rangeStart?: string }
    if (!tabName || !rows) return res.status(400).json({ error: 'tabName and rows required' })
    try {
      const connector = connectorRegistry.get('google-sheets') as import('../../connectors/google-sheets/sheets-connector.js').SheetsConnector
      const result = await connector.write({ tabName, rows, mode: mode ?? 'append', rangeStart })
      res.json(result)
    } catch (err) {
      res.status(500).json({ error: String(err) })
    }
  })

  // ─── STATS ───────────────────────────────────────────────────────────────────
  app.get('/api/connectors/stats', (req, res) => {
    const totalDrafts = db.prepare("SELECT COUNT(*) as c FROM connector_drafts").get() as { c: number }
    const pendingDrafts = db.prepare("SELECT COUNT(*) as c FROM connector_drafts WHERE status = 'pending_approval'").get() as { c: number }
    const publishedDrafts = db.prepare("SELECT COUNT(*) as c FROM connector_drafts WHERE status = 'published'").get() as { c: number }
    const rejectedDrafts = db.prepare("SELECT COUNT(*) as c FROM connector_drafts WHERE status = 'rejected'").get() as { c: number }
    const totalEvents = db.prepare("SELECT COUNT(*) as c FROM connector_inbound_events").get() as { c: number }
    const eventsByPlatform = db.prepare("SELECT platform, COUNT(*) as count FROM connector_inbound_events GROUP BY platform").all()

    res.json({
      drafts: { total: totalDrafts.c, pending: pendingDrafts.c, published: publishedDrafts.c, rejected: rejectedDrafts.c },
      events: { total: totalEvents.c, byPlatform: eventsByPlatform },
      publishRate: totalDrafts.c > 0 ? (publishedDrafts.c / totalDrafts.c) : 0,
    })
  })
}
```

- [ ] **Step 3: Register in routes.ts**

Open `server/modules/routes.ts` and add:

```typescript
import { registerConnectorRoutes } from './routes/connectors.js'
```

Inside `registerApiRoutes(ctx)`, add:

```typescript
  registerConnectorRoutes(ctx.app, ctx.db, ctx.broadcast ?? (() => {}))
```

> **Note:** Find where `ctx.broadcast` is defined. If not on RuntimeContext, use the `broadcast` function from the hub directly. Check `server/modules/routes/core/tasks/crud.ts` to see exactly how `broadcast` is accessed — match that pattern.

- [ ] **Step 4: Test routes are registered**

```bash
npx tsx server/index.ts &
sleep 3
curl -s http://localhost:8000/api/connectors | python3 -m json.tool
kill %1
```

Expected: JSON array with `[{platform: 'x', status: 'disconnected'}, ...]`

- [ ] **Step 5: Commit**

```bash
git add server/modules/routes/connectors.ts server/modules/routes.ts
git commit -m "feat(connectors): add /api/connectors/* REST routes — auth, drafts, events, stats"
```

---

## Task 24: Agent Tools

**Files:**
- Create: `server/connectors/agent-tools.ts`

- [ ] **Step 1: Create agent-tools.ts**

```typescript
// server/connectors/agent-tools.ts
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { connectorRegistry } from './registry.js'
import type { ConnectorPlatform, ReadQuery, WritePayload } from './types.js'
import type { SheetsConnector } from './google-sheets/sheets-connector.js'

export interface ConnectorToolDeps {
  db: DatabaseSync
  broadcast: (type: string, payload: unknown) => void
  sendDiscordApprovalNotification: (draft: Record<string, unknown>) => Promise<string | null>
}

/**
 * Factory — called at task spawn time for Marketing agents.
 * agentId is bound via closure so the agent cannot spoof its identity.
 *
 * Usage in task runner (server/modules/workflow/):
 *   if (agent.department_id === MARKETING_DEPT_ID) {
 *     const tools = buildConnectorTools(agent.id, deps)
 *     injectIntoAgentContext(tools)
 *   }
 */
export function buildConnectorTools(agentId: string, deps: ConnectorToolDeps) {
  return {
    /**
     * create_draft — Submit content for CEO approval.
     * NEVER publishes directly. All posts require approval.
     */
    async create_draft(params: {
      platform: ConnectorPlatform
      content: string
      taskId: string
      replyTo?: string
      scheduledAt?: string
    }): Promise<{ draftId: string; status: string }> {
      const draftId = randomUUID()
      const nowMs = Date.now()
      deps.db.prepare(`
        INSERT INTO connector_drafts
          (id, task_id, agent_id, platform, content, reply_to_id, scheduled_at, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'pending_approval', ?, ?)
      `).run(
        draftId,
        params.taskId,
        agentId,
        params.platform,
        params.content,
        params.replyTo ?? null,
        params.scheduledAt ? new Date(params.scheduledAt).getTime() : null,
        nowMs,
        nowMs,
      )
      const draft = deps.db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(draftId)
      deps.broadcast('draft_created', { draft })

      // Send Discord notification
      void deps.sendDiscordApprovalNotification(draft as Record<string, unknown>)
        .then(msgId => {
          if (msgId) deps.db.prepare('UPDATE connector_drafts SET discord_message_id = ? WHERE id = ?').run(msgId, draftId)
        })
        .catch(err => console.error('[AgentTools] Discord notify failed:', err))

      return { draftId, status: 'pending_approval' }
    },

    /**
     * read_sheet — Read data from the LawUnbox Google Sheet.
     * Always read Config tab first to get brand guidelines.
     */
    async read_sheet(params: { tabName: string; range?: string }): Promise<{ rows: string[][]; headers: string[]; totalRows: number }> {
      if (!connectorRegistry.isConnected('google-sheets')) {
        throw new Error('Google Sheets not connected')
      }
      const connector = connectorRegistry.get('google-sheets') as SheetsConnector
      return connector.getReader().getRange(params.tabName, params.range)
    },

    /**
     * write_sheet — Append rows to the LawUnbox Google Sheet.
     * Call after completing any task to log results.
     */
    async write_sheet(params: { tabName: string; rows: string[][] }): Promise<{ rowsWritten: number }> {
      if (!connectorRegistry.isConnected('google-sheets')) {
        throw new Error('Google Sheets not connected')
      }
      const connector = connectorRegistry.get('google-sheets') as SheetsConnector
      const result = await connector.write({
        tabName: params.tabName,
        rows: params.rows,
        mode: 'append',
      })
      return { rowsWritten: result.rowsWritten }
    },

    /**
     * search_platform — Research recent posts before drafting.
     * Returns recent posts/threads matching the query.
     */
    async search_platform(params: { platform: ConnectorPlatform; query: string }): Promise<{ results: Array<{ id: string; content: string; author: string; url?: string }> }> {
      if (!connectorRegistry.isConnected(params.platform)) {
        throw new Error(`${params.platform} not connected`)
      }
      // For now return empty — search is read-only research, not critical path
      // Implement platform-specific search as needed
      return { results: [] }
    },
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add server/connectors/agent-tools.ts
git commit -m "feat(connectors): add buildConnectorTools factory for Marketing agent task injection"
```

---

## Task 25: Frontend API Client

**Files:**
- Create: `src/api/connectors.ts`

- [ ] **Step 1: Create the API client**

```typescript
// src/api/connectors.ts

const BASE = '/api/connectors'

export type ConnectorStatus = 'connected' | 'disconnected' | 'auth_expired' | 'error'
export type DraftStatus = 'pending_approval' | 'approved' | 'rejected' | 'published' | 'failed'

export interface ConnectorInfo {
  platform: string
  status: ConnectorStatus
  accountHandle?: string
  capabilities?: string[]
}

export interface Draft {
  id: string
  platform: string
  content: string
  status: DraftStatus
  task_id: string | null
  agent_id: string | null
  discord_message_id: string | null
  platform_post_url: string | null
  rejection_reason: string | null
  scheduled_at: number | null
  created_at: number
  updated_at: number
}

export interface InboundEventRow {
  id: string
  platform: string
  type: string
  author: string
  content: string
  url: string | null
  task_id: string | null
  received_at: number
}

export interface ListenConfig {
  platform: string
  enableDMs: boolean
  enableMentions: boolean
  enableKeywords: boolean
  keywords: string[]
  subreddits: string[]
  pollIntervalMs: number
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...init })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText })) as { error: string }
    throw new Error(err.error ?? res.statusText)
  }
  return res.json() as Promise<T>
}

export const connectorsApi = {
  list: () => api<ConnectorInfo[]>(`${BASE}`),

  status: (platform: string) => api<ConnectorInfo>(`${BASE}/${platform}/status`),

  startAuth: (platform: string) =>
    api<{ authUrl: string }>(`${BASE}/${platform}/auth/start`, { method: 'POST' }),

  connectServiceAccount: (serviceAccountJson: string, spreadsheetId: string) =>
    api<{ success: boolean; clientEmail: string }>(`${BASE}/google-sheets/auth/service-account`, {
      method: 'POST',
      body: JSON.stringify({ serviceAccountJson, spreadsheetId }),
    }),

  setWorkbook: (url: string) =>
    api<{ spreadsheetId: string }>(`${BASE}/google-sheets/workbook`, {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),

  disconnect: (platform: string) =>
    api<{ success: boolean }>(`${BASE}/${platform}/disconnect`, { method: 'POST' }),

  test: (platform: string) =>
    api<{ status: string; accountHandle?: string; errorMessage?: string }>(`${BASE}/${platform}/test`, { method: 'POST' }),

  getListenConfig: (platform: string) => api<ListenConfig>(`${BASE}/${platform}/listen-config`),

  updateListenConfig: (platform: string, config: Partial<ListenConfig>) =>
    api<{ success: boolean }>(`${BASE}/${platform}/listen-config`, {
      method: 'PUT', body: JSON.stringify(config),
    }),

  // Drafts
  listDrafts: (params?: { status?: string; platform?: string }) => {
    const qs = new URLSearchParams(params as Record<string, string>).toString()
    return api<Draft[]>(`${BASE}/drafts${qs ? `?${qs}` : ''}`)
  },

  approveDraft: (id: string) =>
    api<{ success: boolean; publishedUrl?: string }>(`${BASE}/drafts/${id}/approve`, { method: 'POST' }),

  rejectDraft: (id: string, reason: string) =>
    api<{ success: boolean }>(`${BASE}/drafts/${id}/reject`, {
      method: 'POST', body: JSON.stringify({ reason }),
    }),

  editDraft: (id: string, content: string) =>
    api<Draft>(`${BASE}/drafts/${id}`, {
      method: 'PATCH', body: JSON.stringify({ content }),
    }),

  deleteDraft: (id: string) =>
    api<{ success: boolean }>(`${BASE}/drafts/${id}`, { method: 'DELETE' }),

  // Events
  listEvents: (params?: { platform?: string; type?: string }) => {
    const qs = new URLSearchParams(params as Record<string, string>).toString()
    return api<InboundEventRow[]>(`${BASE}/events${qs ? `?${qs}` : ''}`)
  },

  // Stats
  stats: () =>
    api<{ drafts: Record<string, number>; events: Record<string, number>; publishRate: number }>(`${BASE}/stats`),
}
```

- [ ] **Step 2: Commit**

```bash
git add src/api/connectors.ts
git commit -m "feat(connectors): add frontend API client for connectors"
```

---

## Task 26: ConnectorCard Component

**Files:**
- Create: `src/components/ConnectorCard.tsx`

- [ ] **Step 1: Create ConnectorCard.tsx**

```tsx
// src/components/ConnectorCard.tsx
import { useState, useEffect } from 'react'
import { connectorsApi, type ConnectorInfo, type ListenConfig } from '../api/connectors.js'

interface ConnectorCardProps {
  platform: 'x' | 'reddit' | 'google-sheets'
  info: ConnectorInfo
  onStatusChange: () => void
}

const PLATFORM_LABELS: Record<string, string> = {
  'x': 'X (Twitter)',
  'reddit': 'Reddit',
  'google-sheets': 'Google Sheets',
}

const PLATFORM_ICONS: Record<string, string> = {
  'x': '𝕏',
  'reddit': '🤖',
  'google-sheets': '📊',
}

export function ConnectorCard({ platform, info, onStatusChange }: ConnectorCardProps) {
  const [listenConfig, setListenConfig] = useState<ListenConfig | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [keywordInput, setKeywordInput] = useState('')
  const [serviceAccountJson, setServiceAccountJson] = useState('')
  const [workbookUrl, setWorkbookUrl] = useState('')
  const [showConfig, setShowConfig] = useState(false)

  const isConnected = info.status === 'connected'

  useEffect(() => {
    if (isConnected && platform !== 'google-sheets') {
      connectorsApi.getListenConfig(platform).then(setListenConfig).catch(console.error)
    }
  }, [platform, isConnected])

  const handleConnect = async () => {
    setLoading(true)
    setError(null)
    try {
      if (platform === 'google-sheets') return // handled separately below
      const { authUrl } = await connectorsApi.startAuth(platform)
      const popup = window.open(authUrl, `${platform}_oauth`, 'width=600,height=700,scrollbars=yes')
      const onMessage = (e: MessageEvent) => {
        if (e.data?.type === 'connector_connected' && e.data?.platform === platform) {
          window.removeEventListener('message', onMessage)
          onStatusChange()
          setLoading(false)
        }
      }
      window.addEventListener('message', onMessage)
      const checkClosed = setInterval(() => {
        if (popup?.closed) {
          clearInterval(checkClosed)
          window.removeEventListener('message', onMessage)
          setLoading(false)
        }
      }, 500)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setLoading(false)
    }
  }

  const handleConnectSheets = async () => {
    setLoading(true)
    setError(null)
    try {
      await connectorsApi.connectServiceAccount(serviceAccountJson, workbookUrl)
      onStatusChange()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const handleDisconnect = async () => {
    setLoading(true)
    try {
      await connectorsApi.disconnect(platform)
      onStatusChange()
    } catch (err) {
      setError(String(err))
    } finally {
      setLoading(false)
    }
  }

  const updateConfig = async (updates: Partial<ListenConfig>) => {
    if (!listenConfig) return
    const updated = { ...listenConfig, ...updates }
    setListenConfig(updated)
    await connectorsApi.updateListenConfig(platform, updated).catch(console.error)
  }

  const addKeyword = async () => {
    if (!keywordInput.trim() || !listenConfig) return
    const keywords = [...listenConfig.keywords, keywordInput.trim().toLowerCase()]
    await updateConfig({ keywords })
    setKeywordInput('')
  }

  const removeKeyword = async (kw: string) => {
    if (!listenConfig) return
    await updateConfig({ keywords: listenConfig.keywords.filter(k => k !== kw) })
  }

  const statusColor = {
    connected: 'text-green-500',
    disconnected: 'text-gray-400',
    auth_expired: 'text-yellow-500',
    error: 'text-red-500',
  }[info.status] ?? 'text-gray-400'

  return (
    <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 mb-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-2xl">{PLATFORM_ICONS[platform]}</span>
          <div>
            <h3 className="font-semibold text-sm">{PLATFORM_LABELS[platform]}</h3>
            <span className={`text-xs ${statusColor}`}>
              {info.status === 'connected' ? `✓ Connected${info.accountHandle ? ` as ${info.accountHandle}` : ''}` : info.status.replace('_', ' ')}
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          {isConnected ? (
            <>
              <button
                onClick={() => setShowConfig(v => !v)}
                className="text-xs px-2 py-1 border rounded hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                {showConfig ? 'Hide settings' : 'Settings'}
              </button>
              <button
                onClick={handleDisconnect}
                disabled={loading}
                className="text-xs px-2 py-1 text-red-600 border border-red-300 rounded hover:bg-red-50"
              >
                Disconnect
              </button>
            </>
          ) : (
            <button
              onClick={platform === 'google-sheets' ? () => setShowConfig(true) : handleConnect}
              disabled={loading}
              className="text-xs px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Connecting...' : 'Connect'}
            </button>
          )}
        </div>
      </div>

      {/* Error */}
      {error && <p className="text-xs text-red-500 mb-2">{error}</p>}

      {/* Google Sheets connect form */}
      {platform === 'google-sheets' && !isConnected && showConfig && (
        <div className="mt-3 space-y-2">
          <textarea
            className="w-full text-xs p-2 border rounded font-mono h-24 resize-none"
            placeholder="Paste service account JSON here..."
            value={serviceAccountJson}
            onChange={e => setServiceAccountJson(e.target.value)}
          />
          <input
            className="w-full text-xs p-2 border rounded"
            placeholder="Google Sheet URL or Spreadsheet ID"
            value={workbookUrl}
            onChange={e => setWorkbookUrl(e.target.value)}
          />
          <button
            onClick={handleConnectSheets}
            disabled={loading || !serviceAccountJson || !workbookUrl}
            className="text-xs px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Connecting...' : 'Connect Sheets'}
          </button>
        </div>
      )}

      {/* Listen config (X and Reddit) */}
      {isConnected && showConfig && platform !== 'google-sheets' && listenConfig && (
        <div className="mt-3 space-y-2 text-sm">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={listenConfig.enableDMs} onChange={e => updateConfig({ enableDMs: e.target.checked })} />
            <span>Monitor DMs</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={listenConfig.enableMentions} onChange={e => updateConfig({ enableMentions: e.target.checked })} />
            <span>Monitor Mentions</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={listenConfig.enableKeywords} onChange={e => updateConfig({ enableKeywords: e.target.checked })} />
            <span>Keyword Monitoring</span>
          </label>
          {listenConfig.enableKeywords && (
            <div>
              <div className="flex flex-wrap gap-1 mb-1">
                {listenConfig.keywords.map(kw => (
                  <span key={kw} className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded flex items-center gap-1">
                    {kw}
                    <button onClick={() => removeKeyword(kw)} className="hover:text-red-600">×</button>
                  </span>
                ))}
              </div>
              <div className="flex gap-1">
                <input
                  className="text-xs p-1 border rounded flex-1"
                  placeholder="Add keyword..."
                  value={keywordInput}
                  onChange={e => setKeywordInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && addKeyword()}
                />
                <button onClick={addKeyword} className="text-xs px-2 py-1 bg-gray-100 rounded hover:bg-gray-200">Add</button>
              </div>
            </div>
          )}
          <div>
            <label className="text-xs text-gray-500">Poll interval</label>
            <select
              className="ml-2 text-xs border rounded p-0.5"
              value={listenConfig.pollIntervalMs}
              onChange={e => updateConfig({ pollIntervalMs: Number(e.target.value) })}
            >
              <option value={30000}>30s</option>
              <option value={60000}>1m</option>
              <option value={300000}>5m</option>
              <option value={900000}>15m</option>
            </select>
          </div>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add src/components/ConnectorCard.tsx
git commit -m "feat(connectors/ui): add ConnectorCard with auth flow and listen config"
```

---

## Task 27: ConnectorsPanel + DraftApprovalQueue + ConnectorMonitor

**Files:**
- Create: `src/components/ConnectorsPanel.tsx`
- Create: `src/components/DraftApprovalQueue.tsx`
- Create: `src/components/ConnectorMonitor.tsx`

- [ ] **Step 1: Create ConnectorsPanel.tsx**

```tsx
// src/components/ConnectorsPanel.tsx
import { useState, useEffect, useCallback } from 'react'
import { ConnectorCard } from './ConnectorCard.js'
import { connectorsApi, type ConnectorInfo } from '../api/connectors.js'

type Tab = 'connections' | 'drafts' | 'monitor'

interface ConnectorsPanelProps {
  activeTab?: Tab
}

export function ConnectorsPanel({ activeTab: initialTab = 'connections' }: ConnectorsPanelProps) {
  const [tab, setTab] = useState<Tab>(initialTab)
  const [connectors, setConnectors] = useState<ConnectorInfo[]>([])
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const data = await connectorsApi.list()
      setConnectors(data)
    } catch (err) {
      console.error('Failed to load connectors:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  const platforms: Array<'x' | 'reddit' | 'google-sheets'> = ['x', 'reddit', 'google-sheets']

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Tab bar */}
      <div className="flex border-b border-gray-200 dark:border-gray-700 px-4 pt-2 gap-4">
        {([['connections', 'Connections'], ['drafts', 'Drafts'], ['monitor', 'Live Monitor']] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`text-sm pb-2 border-b-2 transition-colors ${tab === key ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto p-4">
        {tab === 'connections' && (
          <div>
            <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">Social Media</h2>
            {loading ? (
              <p className="text-sm text-gray-400">Loading...</p>
            ) : (
              platforms.map(platform => {
                const info = connectors.find(c => c.platform === platform) ?? { platform, status: 'disconnected' as const }
                return (
                  <ConnectorCard
                    key={platform}
                    platform={platform}
                    info={info}
                    onStatusChange={refresh}
                  />
                )
              })
            )}
          </div>
        )}
        {tab === 'drafts' && <DraftApprovalQueueLazy />}
        {tab === 'monitor' && <ConnectorMonitorLazy />}
      </div>
    </div>
  )
}

// Lazy wrappers to avoid circular imports
function DraftApprovalQueueLazy() {
  const { DraftApprovalQueue } = require('./DraftApprovalQueue.js') as typeof import('./DraftApprovalQueue.js')
  return <DraftApprovalQueue />
}

function ConnectorMonitorLazy() {
  const { ConnectorMonitor } = require('./ConnectorMonitor.js') as typeof import('./ConnectorMonitor.js')
  return <ConnectorMonitor />
}
```

- [ ] **Step 2: Create DraftApprovalQueue.tsx**

```tsx
// src/components/DraftApprovalQueue.tsx
import { useState, useEffect, useCallback } from 'react'
import { connectorsApi, type Draft } from '../api/connectors.js'
import { useWebSocket } from '../hooks/useWebSocket.js'

type FilterTab = 'pending' | 'approved' | 'published' | 'rejected' | 'failed'

export function DraftApprovalQueue() {
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [activeFilter, setActiveFilter] = useState<FilterTab>('pending')
  const [loading, setLoading] = useState(true)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editContent, setEditContent] = useState('')
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({})
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const { lastMessage } = useWebSocket()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await connectorsApi.listDrafts({ status: activeFilter })
      setDrafts(data)
    } finally {
      setLoading(false)
    }
  }, [activeFilter])

  useEffect(() => { void load() }, [load])

  // Real-time updates
  useEffect(() => {
    if (!lastMessage) return
    if (['draft_created', 'draft_published', 'draft_rejected', 'draft_failed'].includes(lastMessage.type)) {
      void load()
    }
  }, [lastMessage, load])

  const approve = async (id: string) => {
    await connectorsApi.approveDraft(id)
    void load()
  }

  const reject = async (id: string) => {
    await connectorsApi.rejectDraft(id, rejectReason[id] ?? '')
    setRejectingId(null)
    void load()
  }

  const saveEdit = async (id: string) => {
    await connectorsApi.editDraft(id, editContent)
    setEditingId(null)
    void load()
  }

  const platformIcons: Record<string, string> = { x: '𝕏', reddit: '🤖', 'google-sheets': '📊' }

  const tabs: FilterTab[] = ['pending', 'approved', 'published', 'rejected', 'failed']

  return (
    <div>
      {/* Filter tabs */}
      <div className="flex gap-2 mb-4 border-b border-gray-100 dark:border-gray-800 pb-2">
        {tabs.map(t => (
          <button
            key={t}
            onClick={() => setActiveFilter(t)}
            className={`text-xs px-3 py-1 rounded-full capitalize ${activeFilter === t ? 'bg-blue-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {loading && <p className="text-sm text-gray-400">Loading...</p>}

      {!loading && drafts.length === 0 && (
        <p className="text-sm text-gray-400 text-center py-8">No {activeFilter} drafts</p>
      )}

      {drafts.map(draft => (
        <div key={draft.id} className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 mb-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-sm">
              <span>{platformIcons[draft.platform] ?? '📄'}</span>
              <span className="font-medium capitalize">{draft.platform}</span>
              {draft.task_id && <span className="text-gray-400 text-xs">Task #{draft.task_id.slice(0, 8)}</span>}
            </div>
            <span className="text-xs text-gray-400">{new Date(draft.created_at).toLocaleString()}</span>
          </div>

          {/* Content */}
          {editingId === draft.id ? (
            <div className="mb-2">
              <textarea
                className="w-full text-sm p-2 border rounded resize-none h-24"
                value={editContent}
                onChange={e => setEditContent(e.target.value)}
              />
              <div className="flex gap-2 mt-1">
                <button onClick={() => saveEdit(draft.id)} className="text-xs px-2 py-1 bg-blue-600 text-white rounded">Save</button>
                <button onClick={() => setEditingId(null)} className="text-xs px-2 py-1 border rounded">Cancel</button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-gray-700 dark:text-gray-300 mb-2 whitespace-pre-wrap line-clamp-4">{draft.content}</p>
          )}

          {draft.platform_post_url && (
            <a href={draft.platform_post_url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-500 hover:underline block mb-2">
              View post →
            </a>
          )}

          {draft.rejection_reason && (
            <p className="text-xs text-red-500 mb-2">Rejected: {draft.rejection_reason}</p>
          )}

          {/* Actions (pending only) */}
          {draft.status === 'pending_approval' && (
            <div className="flex flex-wrap gap-2 mt-2">
              <button
                onClick={() => { setEditingId(draft.id); setEditContent(draft.content) }}
                className="text-xs px-2 py-1 border rounded hover:bg-gray-50"
              >
                Edit
              </button>
              <button
                onClick={() => approve(draft.id)}
                className="text-xs px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700"
              >
                ✅ Approve
              </button>
              {rejectingId === draft.id ? (
                <div className="flex gap-1 items-center">
                  <input
                    className="text-xs p-1 border rounded"
                    placeholder="Reason (optional)"
                    value={rejectReason[draft.id] ?? ''}
                    onChange={e => setRejectReason(r => ({ ...r, [draft.id]: e.target.value }))}
                  />
                  <button onClick={() => reject(draft.id)} className="text-xs px-2 py-1 bg-red-600 text-white rounded">Send</button>
                  <button onClick={() => setRejectingId(null)} className="text-xs px-1 py-1 border rounded">✕</button>
                </div>
              ) : (
                <button
                  onClick={() => setRejectingId(draft.id)}
                  className="text-xs px-3 py-1 bg-red-100 text-red-700 rounded hover:bg-red-200"
                >
                  ❌ Reject
                </button>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 3: Create ConnectorMonitor.tsx**

```tsx
// src/components/ConnectorMonitor.tsx
import { useState, useEffect, useRef } from 'react'
import { connectorsApi, type InboundEventRow } from '../api/connectors.js'
import { useWebSocket } from '../hooks/useWebSocket.js'

export function ConnectorMonitor() {
  const [events, setEvents] = useState<InboundEventRow[]>([])
  const [platformFilter, setPlatformFilter] = useState<string>('all')
  const [loading, setLoading] = useState(true)
  const bottomRef = useRef<HTMLDivElement>(null)
  const { lastMessage } = useWebSocket()

  useEffect(() => {
    connectorsApi.listEvents({ platform: platformFilter === 'all' ? undefined : platformFilter })
      .then(setEvents)
      .finally(() => setLoading(false))
  }, [platformFilter])

  // Real-time: prepend new events
  useEffect(() => {
    if (!lastMessage || lastMessage.type !== 'connector_event') return
    const { event } = lastMessage.payload as { event: InboundEventRow }
    setEvents(prev => [event, ...prev.slice(0, 99)])
  }, [lastMessage])

  const platformIcons: Record<string, string> = { x: '𝕏', reddit: '🤖', 'google-sheets': '📊' }
  const typeColors: Record<string, string> = {
    dm: 'bg-blue-100 text-blue-800',
    mention: 'bg-purple-100 text-purple-800',
    keyword_match: 'bg-yellow-100 text-yellow-800',
    reply: 'bg-green-100 text-green-800',
  }

  return (
    <div>
      {/* Filters */}
      <div className="flex gap-2 mb-3">
        {['all', 'x', 'reddit'].map(p => (
          <button
            key={p}
            onClick={() => setPlatformFilter(p)}
            className={`text-xs px-3 py-1 rounded-full ${platformFilter === p ? 'bg-blue-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-600'}`}
          >
            {p === 'all' ? 'All Platforms' : platformIcons[p] + ' ' + p.toUpperCase()}
          </button>
        ))}
      </div>

      {loading && <p className="text-sm text-gray-400">Loading...</p>}

      {!loading && events.length === 0 && (
        <p className="text-sm text-gray-400 text-center py-8">No inbound events yet.<br />Connect a platform and enable monitoring.</p>
      )}

      <div className="space-y-2">
        {events.map(event => (
          <div key={`${event.platform}-${event.id}`} className="border border-gray-100 dark:border-gray-800 rounded p-3 text-sm">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <span className="text-base">{platformIcons[event.platform] ?? '📄'}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${typeColors[event.type] ?? 'bg-gray-100 text-gray-700'}`}>
                  {event.type.replace('_', ' ')}
                </span>
                <span className="text-gray-500 font-medium">@{event.author}</span>
              </div>
              <span className="text-xs text-gray-400">{new Date(event.received_at).toLocaleTimeString()}</span>
            </div>
            <p className="text-gray-700 dark:text-gray-300 text-xs line-clamp-2">{event.content}</p>
            {event.task_id && (
              <p className="text-xs text-blue-500 mt-1">→ Task #{event.task_id.slice(0, 8)} created</p>
            )}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run TypeScript check**

```bash
npx tsc --noEmit -p tsconfig.app.json 2>&1 | grep -i "connectors\|ConnectorCard\|DraftApproval\|ConnectorMonitor" | head -20
```

Expected: no errors (or only minor type issues to fix)

- [ ] **Step 5: Commit**

```bash
git add src/components/ConnectorsPanel.tsx src/components/DraftApprovalQueue.tsx src/components/ConnectorMonitor.tsx
git commit -m "feat(connectors/ui): add ConnectorsPanel, DraftApprovalQueue, ConnectorMonitor"
```

---

## Task 28: App Navigation Integration

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/hooks/useWebSocket.ts`

- [ ] **Step 1: Read App.tsx to understand sidebar nav pattern**

```bash
grep -n "sidebar\|NavItem\|Link\|route\|path=" src/App.tsx | head -20
```

Note: find where existing nav items (TaskBoard, Dashboard, etc.) are defined.

- [ ] **Step 2: Add Connectors nav item to App.tsx**

Find the nav items section in `src/App.tsx`. Add a Connectors entry using the same pattern as existing nav items:

```tsx
// Import at top
import { ConnectorsPanel } from './components/ConnectorsPanel.js'

// In nav items array / sidebar — add after existing items:
{ path: '/connectors', label: 'Connectors', icon: '🔌' }

// In routes section — add route:
<Route path="/connectors/*" element={<ConnectorsPanel />} />
```

> **Note:** The exact JSX depends on how `App.tsx` is structured (it uses `react-router-dom`). Read the file carefully and match the exact existing pattern for nav items and routes. Do not restructure existing navigation.

- [ ] **Step 3: Add WebSocket event handling to useWebSocket.ts**

Read `src/hooks/useWebSocket.ts`. Ensure the hook exposes `lastMessage` with `type` and `payload`. The new event types that need to flow through:
- `connector_status`
- `connector_event`
- `draft_created`
- `draft_published`
- `draft_rejected`
- `draft_failed`
- `sheets_updated`
- `calendar_task_created`

These should work automatically if `useWebSocket` already returns raw messages. If it filters event types, add the new types to the allowlist.

```bash
grep -n "type\|payload\|message" src/hooks/useWebSocket.ts | head -20
```

If the hook already passes through all message types, no change needed.

- [ ] **Step 4: Add pending draft badge to nav**

In the Connectors nav item, show a badge with pending draft count:

```tsx
// In the ConnectorsPanel nav section, add live badge
// This subscribes to draft_created/draft_rejected WebSocket events
// and fetches pending count on mount

// Simple approach: add a small hook inside ConnectorsPanel or App.tsx:
const [pendingDrafts, setPendingDrafts] = useState(0)
useEffect(() => {
  connectorsApi.stats().then(s => setPendingDrafts(s.drafts.pending)).catch(() => {})
}, [])
// Re-fetch when draft_created or draft_rejected WS events arrive
```

- [ ] **Step 5: Run dev server and verify UI**

```bash
npm run dev &
sleep 5
open http://localhost:5173
```

Navigate to `/connectors` — verify ConnectorsPanel loads with 3 connector cards (X, Reddit, Google Sheets all showing "disconnected").

- [ ] **Step 6: Commit**

```bash
git add src/App.tsx src/hooks/useWebSocket.ts
git commit -m "feat(connectors/ui): add Connectors to sidebar navigation with badge"
```

---

## Phase 3 Final Verification

- [ ] **Run all backend tests**

```bash
npx vitest run server/
```

Expected: All existing tests + new connector tests pass.

- [ ] **TypeScript check frontend**

```bash
npx tsc --noEmit -p tsconfig.app.json
```

Expected: No errors.

- [ ] **TypeScript check backend**

```bash
npx tsc --noEmit -p tsconfig.node.json
```

Expected: No errors in connector files.

- [ ] **Full dev server smoke test**

```bash
npm run dev &
sleep 5
curl -s http://localhost:8000/api/connectors | python3 -m json.tool
curl -s http://localhost:8000/api/connectors/stats | python3 -m json.tool
```

Expected: Both endpoints return valid JSON.

- [ ] **Final Phase 3 commit**

```bash
git add -A
git commit -m "feat(connectors): Phase 3 complete — API routes, agent tools, full frontend (ConnectorsPanel, DraftApprovalQueue, ConnectorMonitor, navigation)"
```
