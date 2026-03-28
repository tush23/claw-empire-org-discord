// server/connectors/google-sheets/sheets-connector.ts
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
