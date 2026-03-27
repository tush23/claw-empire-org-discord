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
