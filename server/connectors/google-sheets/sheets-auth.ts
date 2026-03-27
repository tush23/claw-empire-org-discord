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
