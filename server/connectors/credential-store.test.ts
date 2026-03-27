import { describe, it, expect, beforeEach } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { createCredentialStore } from './credential-store.js'
import type { ConnectorCredentials } from './types.js'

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

  it('updateTokens throws when platform does not exist', () => {
    expect(() => store.updateTokens('x', 'token', undefined, undefined))
      .toThrow("updateTokens: no credential row for platform 'x'")
  })
})
