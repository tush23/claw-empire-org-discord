// src/api/connectors.ts

const BASE = '/api/connectors'

export type ConnectorStatus = 'connected' | 'disconnected' | 'auth_expired' | 'error'
export type DraftStatus = 'pending_approval' | 'approved' | 'rejected' | 'published' | 'failed'

export interface ConnectorInfo {
  platform: string
  status: ConnectorStatus
  accountHandle?: string
  capabilities?: string[]
}

export interface Draft {
  id: string
  platform: string
  content: string
  status: DraftStatus
  task_id: string | null
  agent_id: string | null
  discord_message_id: string | null
  platform_post_id: string | null
  platform_post_url: string | null
  rejection_reason: string | null
  scheduled_at: number | null
  created_at: number
  updated_at: number
}

export interface InboundEventRow {
  id: string
  platform: string
  type: string
  author: string
  content: string
  url: string | null
  task_id: string | null
  received_at: number
}

export interface ListenConfig {
  platform: string
  enableDMs: boolean
  enableMentions: boolean
  enableKeywords: boolean
  keywords: string[]
  subreddits: string[]
  pollIntervalMs: number
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...init })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText })) as { error: string }
    throw new Error(err.error ?? res.statusText)
  }
  return res.json() as Promise<T>
}

export const connectorsApi = {
  list: () => api<ConnectorInfo[]>(`${BASE}`),

  status: (platform: string) => api<ConnectorInfo>(`${BASE}/${platform}/status`),

  startAuth: (platform: string) =>
    api<{ authUrl: string }>(`${BASE}/${platform}/auth/start`, { method: 'POST' }),

  connectServiceAccount: (serviceAccountJson: string, spreadsheetUrl: string) =>
    api<{ success: boolean }>(`${BASE}/google-sheets/connect`, {
      method: 'POST',
      body: JSON.stringify({ serviceAccountJson, spreadsheetUrl }),
    }),

  test: (platform: string) =>
    api<{ status: string; accountHandle?: string; errorMessage?: string }>(`${BASE}/${platform}/test`, { method: 'POST' }),

  disconnect: (platform: string) =>
    api<{ success: boolean }>(`${BASE}/${platform}/disconnect`, { method: 'POST' }),

  getListenConfig: (platform: string) => api<ListenConfig>(`${BASE}/${platform}/listen-config`),

  updateListenConfig: (platform: string, config: Partial<ListenConfig>) =>
    api<{ success: boolean }>(`${BASE}/${platform}/listen-config`, {
      method: 'PUT', body: JSON.stringify(config),
    }),

  // Drafts
  listDrafts: (params?: { status?: string; platform?: string }) => {
    const qs = new URLSearchParams(params as Record<string, string>).toString()
    return api<Draft[]>(`${BASE}/drafts${qs ? `?${qs}` : ''}`)
  },

  getDraft: (id: string) => api<Draft>(`${BASE}/drafts/${id}`),

  approveDraft: (id: string) =>
    api<{ success: boolean; publishedUrl?: string }>(`${BASE}/drafts/${id}/approve`, { method: 'POST' }),

  rejectDraft: (id: string, reason: string) =>
    api<{ success: boolean }>(`${BASE}/drafts/${id}/reject`, {
      method: 'POST', body: JSON.stringify({ reason }),
    }),

  editDraft: (id: string, content: string) =>
    api<Draft>(`${BASE}/drafts/${id}`, {
      method: 'PATCH', body: JSON.stringify({ content }),
    }),

  deleteDraft: (id: string) =>
    api<{ success: boolean }>(`${BASE}/drafts/${id}`, { method: 'DELETE' }),

  // Events
  listEvents: (params?: { platform?: string; type?: string }) => {
    const qs = new URLSearchParams(params as Record<string, string>).toString()
    return api<InboundEventRow[]>(`${BASE}/events${qs ? `?${qs}` : ''}`)
  },

  getEvent: (id: string) => api<InboundEventRow>(`${BASE}/events/${id}`),

  // Stats
  stats: () =>
    api<{ drafts: Record<string, number>; events: Record<string, number>; publishRate: number }>(`${BASE}/stats`),

  // Google Sheets specific
  getTabs: () => api<{ tabs: string[] }>(`${BASE}/google-sheets/tabs`),

  readSheet: (tabName: string, range?: string) =>
    api<{ rows: string[][]; headers: string[]; totalRows: number }>(
      `${BASE}/google-sheets/read?tab=${encodeURIComponent(tabName)}${range ? `&range=${encodeURIComponent(range)}` : ''}`
    ),

  writeSheet: (tabName: string, rows: string[][]) =>
    api<{ rowsWritten: number }>(`${BASE}/google-sheets/write`, {
      method: 'POST',
      body: JSON.stringify({ tabName, rows, mode: 'append' }),
    }),

  syncBulk: (tabName?: string) =>
    api<{ success: boolean; importedCount: number }>(`${BASE}/google-sheets/sync-bulk`, {
      method: 'POST',
      body: JSON.stringify({ tabName }),
    }),

  getAnalytics: () =>
    api<{ summary: any[]; history: any[] }>(`${BASE}/analytics`),

  refreshAnalytics: () =>
    api<{ success: boolean; updatedCount: number }>(`${BASE}/analytics/refresh`, { method: 'POST' }),
}
