// server/connectors/linkedin/linkedin-connector.ts
import type { DatabaseSync } from 'node:sqlite'
import type {
  IConnector, ConnectorPlatform, ConnectorCapability,
  ConnectorCredentials, ConnectorHealth,
  ContentDraft, PublishResult,
  ListenConfig, InboundEvent,
  MetricSnapshot
} from '../types.js'
import { LinkedInPublisher } from './linkedin-publisher.js'
import { LinkedInListener } from './linkedin-listener.js'

export class LinkedInConnector implements IConnector {
  readonly platform: ConnectorPlatform = 'linkedin'
  readonly capabilities: ConnectorCapability[] = ['publish', 'metrics' as any]

  private publisher: LinkedInPublisher | null = null
  private listener: LinkedInListener | null = null
  private db: DatabaseSync | null = null
  private connected = false
  private accountHandle = ''

  constructor(opts?: { db?: DatabaseSync }) {
    this.db = opts?.db ?? null
  }

  async connect(credentials: ConnectorCredentials): Promise<void> {
    this.accountHandle = credentials.accountHandle
    const personId = (credentials.extra as { personId?: string })?.personId
    if (!personId) throw new Error('LinkedIn requires personId in credentials extra')

    this.publisher = new LinkedInPublisher()
    this.publisher.setCredentials(credentials.accessToken, personId)

    if (this.db) {
      this.listener = new LinkedInListener({ db: this.db })
      this.listener.setCredentials(credentials.accessToken, personId)
    }

    this.connected = true
  }

  async disconnect(): Promise<void> {
    await this.listener?.stop()
    this.publisher = null
    this.listener = null
    this.connected = false
  }

  async healthCheck(): Promise<ConnectorHealth> {
    if (!this.connected) return { status: 'error', errorMessage: 'not connected', lastCheckedAt: new Date() }
    return { status: 'healthy', accountHandle: this.accountHandle, lastCheckedAt: new Date() }
  }

  async publish(draft: ContentDraft): Promise<PublishResult> {
    if (!this.publisher) throw new Error('LinkedInConnector: not connected')
    return this.publisher.publish(draft)
  }

  async getMetrics(platformPostId: string): Promise<MetricSnapshot> {
    if (!this.publisher) throw new Error('LinkedInConnector: not connected')
    return this.publisher.getMetrics(platformPostId)
  }

  async startListening(config: ListenConfig): Promise<void> {
    if (!this.listener) throw new Error('LinkedInConnector: no listener (db required)')
    await this.listener.start(config)
  }

  async stopListening(): Promise<void> {
    await this.listener?.stop()
  }

  onEvent(handler: (event: InboundEvent) => void): void {
    this.listener?.onEvent(handler)
  }
}
