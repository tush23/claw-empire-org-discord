// server/connectors/github/github-connector.ts
import type { IConnector, ConnectorCapability, ConnectorHealth } from '../types.js'
import type { GitHubCredentials } from './github-types.js'

export class GitHubConnector implements IConnector {
  readonly platform = 'github'
  readonly capabilities: ConnectorCapability[] = ['read', 'write']
  private token: string | null = null
  private baseUrl = 'https://api.github.com'

  async connect(credentials: any): Promise<void> {
    this.token = credentials.accessToken
  }

  async disconnect(): Promise<void> {
    this.token = null
  }

  async healthCheck(): Promise<ConnectorHealth> {
    if (!this.token) return { status: 'error', lastCheckedAt: new Date(), errorMessage: 'Not connected' }
    try {
      const res = await fetch(`${this.baseUrl}/user`, {
        headers: { Authorization: `Bearer ${this.token}`, 'User-Agent': 'AION/1.0' }
      })
      if (res.status === 401) return { status: 'auth_expired', lastCheckedAt: new Date() }
      if (!res.ok) return { status: 'error', lastCheckedAt: new Date(), errorMessage: `HTTP ${res.status}` }
      return { status: 'healthy', lastCheckedAt: new Date() }
    } catch (err) {
      return { status: 'error', lastCheckedAt: new Date(), errorMessage: String(err) }
    }
  }

  async listRepos(owner: string): Promise<any[]> {
    const res = await this.apiFetch(`/users/${owner}/repos?per_page=30&sort=updated`)
    return res.ok ? (await res.json() as any[]) : []
  }

  async listIssues(owner: string, repo: string, state = 'open'): Promise<any[]> {
    const res = await this.apiFetch(`/repos/${owner}/${repo}/issues?state=${state}&per_page=20`)
    return res.ok ? (await res.json() as any[]) : []
  }

  async listPRs(owner: string, repo: string, state = 'open'): Promise<any[]> {
    const res = await this.apiFetch(`/repos/${owner}/${repo}/pulls?state=${state}&per_page=20`)
    return res.ok ? (await res.json() as any[]) : []
  }

  async createIssue(owner: string, repo: string, title: string, body: string, labels?: string[]): Promise<any> {
    const res = await this.apiFetch(`/repos/${owner}/${repo}/issues`, {
      method: 'POST',
      body: JSON.stringify({ title, body, labels: labels ?? [] }),
    })
    return res.json()
  }

  private apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
    if (!this.token) throw new Error('GitHubConnector not connected')
    return fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'AION/1.0',
        ...((options.headers as Record<string, string>) ?? {}),
      },
    })
  }
}
