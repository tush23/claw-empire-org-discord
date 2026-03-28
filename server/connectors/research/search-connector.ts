// server/connectors/research/search-connector.ts
import type { 
  IConnector, ConnectorPlatform, ConnectorCapability, 
  ConnectorCredentials, ConnectorHealth 
} from '../types.js'

export class SearchConnector implements IConnector {
  readonly platform: ConnectorPlatform = 'research'
  readonly capabilities: ConnectorCapability[] = ['search', 'trends']

  private apiKey: string | null = null

  async connect(credentials: ConnectorCredentials): Promise<void> {
    this.apiKey = credentials.accessToken
  }

  async disconnect(): Promise<void> {
    this.apiKey = null
  }

  async healthCheck(): Promise<ConnectorHealth> {
    if (!this.apiKey) return { status: 'error', errorMessage: 'No API key', lastCheckedAt: new Date() }
    return { status: 'healthy', lastCheckedAt: new Date() }
  }

  async search(query: string): Promise<any> {
    if (!this.apiKey) throw new Error('SearchConnector: not connected')
    const res = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'X-API-KEY': this.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ q: query }),
    })
    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Serper search failed: ${text}`)
    }
    return res.json()
  }

  async getTrends(category = 'legal tech'): Promise<string[]> {
    if (!this.apiKey) throw new Error('SearchConnector: not connected')
    // Simplistic: use search to find trends
    const res = await this.search(`trending topics in ${category} 2026`)
    // Extract snippet text as dummy "trends" for now
    const results = (res.organic || []).map((r: any) => r.title)
    return results.slice(0, 10)
  }
}
