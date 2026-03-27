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
