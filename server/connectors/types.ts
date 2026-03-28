export type ConnectorPlatform =
  | 'x'
  | 'reddit'
  | 'google-sheets'
  | 'instagram'
  | 'linkedin'
  | 'threads'
  | 'research'
  | 'github'

export type ConnectorCapability =
  | 'publish'
  | 'listen_dm'
  | 'listen_mention'
  | 'listen_keyword'
  | 'read'
  | 'write'
  | 'search'
  | 'trends'

export interface ConnectorCredentials {
  accessToken: string
  refreshToken?: string
  expiresAt?: Date
  scopes: string[]
  accountHandle: string
  extra?: Record<string, unknown>
}

export interface ConnectorHealth {
  status: 'healthy' | 'degraded' | 'auth_expired' | 'error'
  accountHandle?: string
  lastCheckedAt: Date
  errorMessage?: string
}

export interface InboundEvent {
  id: string
  platform: ConnectorPlatform
  type: 'dm' | 'mention' | 'keyword_match' | 'reply'
  author: string
  content: string
  url?: string
  metadata: Record<string, unknown>
  receivedAt: Date
}

export interface ContentDraft {
  id: string
  platform: ConnectorPlatform
  agentId: string
  taskId: string
  content: string
  mediaUrls?: string[]
  scheduledAt?: Date
  replyTo?: string
  metadata: Record<string, unknown>
}

export interface PublishResult {
  platformPostId: string
  platformPostUrl: string
  publishedAt: Date
  metadata: Record<string, unknown>
}

export interface MetricSnapshot {
  likes: number
  shares: number
  comments: number
  impressions?: number
}

export interface ListenConfig {
  enableDMs: boolean
  enableMentions: boolean
  enableKeywords: boolean
  keywords: string[]
  subreddits?: string[]
  pollIntervalMs: number
}

export interface ReadQuery {
  tabName: string
  range?: string
  filters?: Record<string, string>
}

export interface ReadResult {
  rows: string[][]
  headers: string[]
  totalRows: number
}

export interface WritePayload {
  tabName: string
  rows: string[][]
  mode: 'append' | 'update'
  rangeStart?: string
}

export interface WriteResult {
  rowsWritten: number
  updatedRange: string
}

export interface IConnector {
  readonly platform: ConnectorPlatform
  readonly capabilities: ConnectorCapability[]

  connect(credentials: ConnectorCredentials): Promise<void>
  disconnect(): Promise<void>
  healthCheck(): Promise<ConnectorHealth>

  publish?(draft: ContentDraft): Promise<PublishResult>
  getMetrics?(platformPostId: string): Promise<MetricSnapshot>

  startListening?(config: ListenConfig): Promise<void>
  stopListening?(): Promise<void>
  onEvent?: (handler: (event: InboundEvent) => void) => void

  read?(query: ReadQuery): Promise<ReadResult>
  write?(payload: WritePayload): Promise<WriteResult>

  search?(query: string, options?: Record<string, unknown>): Promise<any>
  getTrends?(category?: string): Promise<string[]>
}

// StoredDraft — DB row shape returned from connector_drafts
export interface StoredDraft {
  id: string
  task_id: string | null
  agent_id: string | null
  platform: ConnectorPlatform
  content: string
  media_urls_json: string
  reply_to_id: string | null
  scheduled_at: string | null
  status: 'pending_approval' | 'approved' | 'rejected' | 'published' | 'failed'
  discord_message_id: string | null
  platform_post_id: string | null
  platform_post_url: string | null
  published_at: string | null
  rejection_reason: string | null
  created_at: string
  updated_at: string
}
