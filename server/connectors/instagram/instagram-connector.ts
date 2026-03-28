// server/connectors/instagram/instagram-connector.ts
import type { DatabaseSync } from 'node:sqlite'
import type {
  IConnector, ConnectorPlatform, ConnectorCapability,
  ConnectorCredentials, ConnectorHealth,
  ContentDraft, PublishResult,
  ListenConfig, InboundEvent,
  MetricSnapshot
} from '../types.js'
import { InstagramPublisher } from './instagram-publisher.js'
import { InstagramListener } from './instagram-listener.js'

export class InstagramConnector implements IConnector {
  readonly platform: ConnectorPlatform = 'instagram'
  readonly capabilities: ConnectorCapability[] = ['publish', 'listen_mention', 'metrics' as any]

  private publisher: InstagramPublisher | null = null
  private listener: InstagramListener | null = null
  private db: DatabaseSync | null = null
  private connected = false
  private accountHandle = ''

  constructor(opts?: { db?: DatabaseSync }) {
    this.db = opts?.db ?? null
  }

  async connect(credentials: ConnectorCredentials): Promise<void> {
    this.accountHandle = credentials.accountHandle
    const businessId = (credentials.extra as { businessId?: string })?.businessId
    if (!businessId) throw new Error('Instagram requires businessId in credentials extra')

    this.publisher = new InstagramPublisher()
    this.publisher.setCredentials(credentials.accessToken, businessId)

    if (this.db) {
      this.listener = new InstagramListener({ db: this.db })
      this.listener.setCredentials(credentials.accessToken, businessId)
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
    if (!this.publisher) throw new Error('InstagramConnector: not connected')
    return this.publisher.publish(draft)
  }

  async getMetrics(platformPostId: string): Promise<MetricSnapshot> {
    if (!this.publisher) throw new Error('InstagramConnector: not connected')
    return this.publisher.getMetrics(platformPostId)
  }

  async startListening(config: ListenConfig): Promise<void> {
    if (!this.listener) throw new Error('InstagramConnector: no listener (db required)')
    await this.listener.start(config)
  }

  async stopListening(): Promise<void> {
    await this.listener?.stop()
  }

  onEvent(handler: (event: InboundEvent) => void): void {
    this.listener?.onEvent(handler)
  }
}
