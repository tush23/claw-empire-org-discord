// server/connectors/credential-store.ts
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import type { ConnectorCredentials, ConnectorPlatform } from './types.js'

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
  if (encryptionSecret.length < 32) {
    throw new Error('encryptionSecret must be at least 32 characters')
  }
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
      const result = db.prepare(`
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
      if ((result as { changes: number }).changes === 0) {
        throw new Error(`updateTokens: no credential row for platform '${platform}'`)
      }
    },
  }
}
