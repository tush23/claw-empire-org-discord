// server/modules/routes/connectors.ts
import { randomBytes } from 'node:crypto'
import type { Express } from 'express'
import type { DatabaseSync } from 'node:sqlite'
import { connectorRegistry, createConnector } from '../../connectors/registry.js'
import { validateServiceAccountJson } from '../../connectors/google-sheets/sheets-auth.js'
import { createCredentialStore } from '../../connectors/credential-store.js'
import type { ConnectorPlatform, ListenConfig } from '../../connectors/types.js'

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000  // 10 minutes

function getClientCredentials(platform: ConnectorPlatform): { clientId: string; clientSecret: string } {
  switch (platform) {
    case 'x':
      return {
        clientId: process.env.OAUTH_X_CLIENT_ID ?? '',
        clientSecret: process.env.OAUTH_X_CLIENT_SECRET ?? '',
      }
    case 'reddit':
      return {
        clientId: process.env.OAUTH_REDDIT_CLIENT_ID ?? '',
        clientSecret: process.env.OAUTH_REDDIT_CLIENT_SECRET ?? '',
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

  // ─── AUTHENTICATION ────────────────────────────────────────────────────────
  app.post('/api/connectors/:platform/auth/start', async (req, res) => {
    const { platform } = req.params as { platform: ConnectorPlatform }
    const { redirectTo = '/' } = req.body as { redirectTo?: string }

    try {
      const { clientId } = getClientCredentials(platform)
      const state = randomBytes(16).toString('hex')
      const callbackPath = `/api/connectors/${platform}/auth/callback`
      const redirectUri = getRedirectUri(platform, `${req.protocol}://${req.get('host')}`)

      let authUrl = ''
      let codeVerifier: string | undefined

      if (platform === 'x') {
        const { generatePKCE, buildXAuthUrl } = await import('../../connectors/x/x-auth.js')
        const { verifier, challenge } = await generatePKCE()
        codeVerifier = verifier
        authUrl = buildXAuthUrl({ clientId, redirectUri, state, challenge })
      } else if (platform === 'reddit') {
        const { buildRedditAuthUrl } = await import('../../connectors/reddit/reddit-auth.js')
        authUrl = buildRedditAuthUrl({ clientId, redirectUri, state })
      } else {
        return res.status(400).json({ error: `OAuth not supported for platform: ${platform}` })
      }

      // Save state for callback verification
      db.prepare(`
        INSERT INTO connector_oauth_states (state, platform, code_verifier, expires_at)
        VALUES (?, ?, ?, ?)
      `).run(state, platform, codeVerifier ?? null, Date.now() + OAUTH_STATE_TTL_MS)

      res.json({ authUrl })
    } catch (err) {
      res.status(500).json({ error: String(err) })
    }
  })

  app.get('/api/connectors/:platform/auth/callback', async (req, res) => {
    const { platform } = req.params as { platform: ConnectorPlatform }
    const { code, state: stateId, error } = req.query as { code?: string; state?: string; error?: string }

    if (error) return res.status(400).send(`Auth failed: ${error}`)
    if (!code || !stateId) return res.status(400).send('Missing code or state')

    try {
      // 1. Verify state
      const stateRow = db.prepare('SELECT * FROM connector_oauth_states WHERE state = ? AND platform = ?').get(stateId) as { code_verifier: string | null; expires_at: number } | undefined
      if (!stateRow || stateRow.expires_at < Date.now()) {
        return res.status(400).send('Invalid or expired state')
      }
      db.prepare('DELETE FROM connector_oauth_states WHERE state = ?').run(stateId)

      // 2. Exchange code
      const { clientId, clientSecret } = getClientCredentials(platform)
      const redirectUri = getRedirectUri(platform, `${req.protocol}://${req.get('host')}`)

      let tokens: { accessToken: string; refreshToken?: string; expiresAt?: Date; scopes: string[]; accountHandle?: string }

      if (platform === 'x') {
        const { exchangeXCode } = await import('../../connectors/x/x-auth.js')
        const result = await exchangeXCode({ code, verifier: stateRow.code_verifier!, clientId, clientSecret, redirectUri })
        tokens = { ...result, accountHandle: 'x_user' } // handle would ideally come from a 'me' call
      } else if (platform === 'reddit') {
        const { exchangeRedditCode } = await import('../../connectors/reddit/reddit-auth.js')
        const result = await exchangeRedditCode({ code, clientId, clientSecret, redirectUri })
        tokens = { ...result, accountHandle: 'reddit_user' }
      } else {
        return res.status(400).send('Unsupported platform')
      }

      // 3. Save credentials
      credentialStore.save(platform, {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresAt: tokens.expiresAt,
        scopes: tokens.scopes,
        accountHandle: tokens.accountHandle ?? platform,
      })

      // 4. Initialize/Connect the connector
      const connector = await createConnector(platform)
      await connector.connect({
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresAt: tokens.expiresAt,
        scopes: tokens.scopes,
        accountHandle: tokens.accountHandle ?? platform,
      })
      connectorRegistry.register(connector)

      // 5. Broadcast success and close popup
      broadcast('connector_status', { platform, status: 'connected' })
      res.send(`
        <script>
          window.opener.postMessage({ type: 'connector_connected', platform: '${platform}' }, '*');
          window.close();
        </script>
        <h1>Connected!</h1>
        <p>You can close this window now.</p>
      `)
    } catch (err) {
      console.error(`[Connectors] Callback error for ${platform}:`, err)
      res.status(500).send(`Callback error: ${String(err)}`)
    }
  })

  app.get('/api/connectors/analytics', async (_req, res) => {
    try {
      const { AnalyticsService } = await import('../../connectors/analytics-service.js')
      const service = new AnalyticsService(db)
      const summary = service.getAnalyticsSummary()
      
      const history = db.prepare(`
        SELECT h.*, d.platform, d.content
        FROM connector_metrics_history h
        JOIN connector_drafts d ON h.draft_id = d.id
        ORDER BY h.captured_at DESC
        LIMIT 50
      `).all()

      res.json({ summary, history })
    } catch (err) {
      res.status(500).json({ error: String(err) })
    }
  })

  app.post('/api/connectors/analytics/refresh', async (_req, res) => {
    try {
      const { AnalyticsService } = await import('../../connectors/analytics-service.js')
      const service = new AnalyticsService(db)
      const updatedCount = await service.scrapeAllActiveMetrics()
      broadcast('analytics_updated', { updatedCount })
      res.json({ success: true, updatedCount })
    } catch (err) {
      res.status(500).json({ error: String(err) })
    }
  })

  app.post('/api/connectors/:platform/autoschedule', async (req, res) => {
    const { platform } = req.params
    try {
      const { QueueSchedulerService } = await import('../../connectors/scheduler-service.js')
      const service = new QueueSchedulerService(db)
      const count = await service.autoSchedulePendingDrafts(platform)
      res.json({ success: true, scheduledCount: count })
    } catch (err) {
      res.status(500).json({ error: String(err) })
    }
  })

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
    const drafts = db.prepare(sql).all(...(params as any[]))
    res.json(drafts)
  })

  app.get('/api/connectors/drafts/:id', (req, res) => {
    const draft = db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(req.params.id)
    if (!draft) return res.status(404).json({ error: 'not_found' })
    res.json(draft)
  })

  app.post('/api/connectors/drafts', async (req, res) => {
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
        `).run(result.platformPostId as any, result.platformPostUrl as any, nowMs as any, nowMs as any, row.id as any)
        if (row.task_id) {
          db.prepare("UPDATE tasks SET status = 'done', result = ?, completed_at = ?, updated_at = ? WHERE id = ?")
            .run(`Published: ${result.platformPostUrl}`, nowMs as any, nowMs as any, row.task_id as any)
        }
        broadcast('draft_published', { draft: db.prepare('SELECT * FROM connector_drafts WHERE id = ?').get(row.id as any), result })
        return res.json({ success: true, publishedUrl: result.platformPostUrl })
      } catch (err) {
        db.prepare("UPDATE connector_drafts SET status = 'failed', updated_at = ? WHERE id = ?").run(nowMs as any, row.id as any)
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
    res.json(db.prepare(sql).all(...params as any[]))
  })

  app.get('/api/connectors/events/:id', (req, res) => {
    const event = db.prepare('SELECT * FROM connector_inbound_events WHERE id = ?').get(req.params.id)
    if (!event) return res.status(404).json({ error: 'not_found' })
    res.json(event)
  })

  // ─── GOOGLE SHEETS DATA ──────────────────────────────────────────────────────
  app.post('/api/connectors/google-sheets/connect', async (req, res) => {
    const { serviceAccountJson, spreadsheetUrl } = req.body as { serviceAccountJson: string; spreadsheetUrl: string }
    if (!serviceAccountJson || !spreadsheetUrl) return res.status(400).json({ error: 'serviceAccountJson and spreadsheetUrl required' })

    try {
      // Extract spreadsheetId from URL
      const match = spreadsheetUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/)
      const spreadsheetId = match ? match[1] : spreadsheetUrl

      // Verify connection
      const connector = await createConnector('google-sheets') as any
      await connector.connect({
        accessToken: serviceAccountJson,
        accountHandle: 'service_account',
        scopes: [],
        extra: { spreadsheetId, authMode: 'service_account' }
      })

      // Save credentials
      credentialStore.save('google-sheets', {
        accessToken: serviceAccountJson,
        accountHandle: 'service_account',
        scopes: [],
        extra: { spreadsheetId, authMode: 'service_account' }
      })
      connectorRegistry.register(connector)

      broadcast('connector_status', { platform: 'google-sheets', status: 'connected' })
      res.json({ success: true, spreadsheetId })
    } catch (err) {
      res.status(500).json({ error: String(err) })
    }
  })

  app.post('/api/connectors/google-sheets/sync-bulk', async (req, res) => {
    if (!connectorRegistry.isConnected('google-sheets')) {
      return res.status(400).json({ error: 'google-sheets not connected' })
    }
    const { tabName = 'Bulk Staging' } = req.body as { tabName?: string }

    try {
      const { randomUUID } = await import('node:crypto')
      const connector = connectorRegistry.get('google-sheets') as import('../../connectors/google-sheets/sheets-connector.js').SheetsConnector
      const result = await connector.getReader().getRange(tabName, 'A2:D500')

      let importedCount = 0
      const nowMs = Date.now()

      for (const row of result.rows) {
        const [platform, content, scheduledAt, mediaUrl] = row
        if (!platform || !content) continue

        const p = platform.toLowerCase()
        if (!['x', 'reddit', 'google-sheets', 'instagram', 'linkedin', 'threads'].includes(p)) continue

        // Basic dedup check: exact content + platform
        const existing = db.prepare('SELECT id FROM connector_drafts WHERE platform = ? AND content = ?').get(p, content)
        if (existing) continue

        const draftId = randomUUID()
        db.prepare(`
          INSERT INTO connector_drafts (id, platform, content, media_urls_json, scheduled_at, status, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, 'pending_approval', ?, ?)
        `).run(
          draftId,
          p,
          content,
          JSON.stringify(mediaUrl ? [mediaUrl] : []),
          scheduledAt ? new Date(scheduledAt).getTime() : null,
          nowMs,
          nowMs
        )
        importedCount++
      }

      if (importedCount > 0) {
        broadcast('draft_created', { count: importedCount })
      }

      res.json({ success: true, importedCount })
    } catch (err) {
      res.status(500).json({ error: String(err) })
    }
  })

  app.get('/api/connectors/google-sheets/tabs', async (_req, res) => {
    if (!connectorRegistry.isConnected('google-sheets')) {
      return res.status(400).json({ error: 'google-sheets not connected' })
    }
    try {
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

  // Alias: frontend uses /connect, keep backward compat with /auth/service-account
  app.post('/api/connectors/google-sheets/connect', async (req, res) => {
    const { serviceAccountJson, spreadsheetId } = req.body as { serviceAccountJson: string; spreadsheetId: string }
    if (!serviceAccountJson || !spreadsheetId) {
      return res.status(400).json({ error: 'serviceAccountJson and spreadsheetId required' })
    }
    try {
      const { clientEmail } = validateServiceAccountJson(serviceAccountJson)
      const credentials = {
        accessToken: serviceAccountJson,
        scopes: ['https://www.googleapis.com/auth/spreadsheets'],
        accountHandle: clientEmail,
        extra: { spreadsheetId, authMode: 'service_account' as const, serviceAccountEmail: clientEmail },
      }
      credentialStore.save('google-sheets', credentials)
      const connector = await createConnector('google-sheets')
      await connector.connect(credentials)
      connectorRegistry.register(connector)
      broadcast('connector_status', { platform: 'google-sheets', status: 'connected', accountHandle: clientEmail })
      res.json({ success: true, clientEmail })
    } catch (err) {
      res.status(400).json({ error: String(err) })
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

