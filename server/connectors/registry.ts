// server/connectors/registry.ts
import type { IConnector, ConnectorPlatform, InboundEvent } from './types.js'
import type { CredentialStore } from './credential-store.js'
import { SheetsConnector } from './google-sheets/sheets-connector.js'

export class ConnectorRegistry {
  private connectors = new Map<ConnectorPlatform, IConnector>()
  private eventHandlers = new Set<(event: InboundEvent) => void>()

  register(connector: IConnector): void {
    this.connectors.set(connector.platform, connector)
    if (connector.onEvent) {
      connector.onEvent((event) => {
        for (const handler of this.eventHandlers) {
          handler(event)
        }
      })
    }
  }

  onEvent(handler: (event: InboundEvent) => void): void {
    this.eventHandlers.add(handler)
    // Also wire up already registered connectors
    for (const connector of this.connectors.values()) {
      connector.onEvent?.(handler)
    }
  }

  get(platform: ConnectorPlatform): IConnector {
    const connector = this.connectors.get(platform)
    if (!connector) throw new Error(`Connector not registered: ${platform}`)
    return connector
  }

  getAll(): IConnector[] {
    return Array.from(this.connectors.values())
  }

  isConnected(platform: ConnectorPlatform): boolean {
    return this.connectors.has(platform)
  }

  unregister(platform: ConnectorPlatform): void {
    this.connectors.delete(platform)
  }

  /**
   * Called on server boot. Loads all saved credentials and reconnects.
   */
  async bootstrap(
    credentialStore: CredentialStore,
    factory: (platform: ConnectorPlatform) => Promise<IConnector>,
  ): Promise<void> {
    const saved = credentialStore.loadAll()
    for (const { platform, credentials } of saved) {
      try {
        const connector = await factory(platform)
        await connector.connect(credentials)
        this.register(connector)
      } catch (err) {
        console.error(`[ConnectorRegistry] Failed to reconnect ${platform}:`, err)
      }
    }
  }
}

// Singleton — imported by all connector modules
export const connectorRegistry = new ConnectorRegistry()

/**
 * createConnector factory — maps platform string to connector instance.
 * Platform connector classes are added here as each phase is implemented.
 * Phase 1: google-sheets (Task 11)
 * Phase 2: x, reddit (Tasks 17, 18)
 */
export async function createConnector(platform: ConnectorPlatform): Promise<IConnector> {
  switch (platform) {
    case 'google-sheets':
      return new SheetsConnector()
    case 'github': {
      const { GitHubConnector } = await import('./github/github-connector.js')
      return new GitHubConnector()
    }
    case 'x': {
      const { XConnector } = await import('./x/x-connector.js')
      return new XConnector()
    }
    case 'reddit': {
      const { RedditConnector } = await import('./reddit/reddit-connector.js')
      return new RedditConnector()
    }
    case 'research': {
      const { SearchConnector } = await import('./research/search-connector.js')
      return new SearchConnector()
    }
    case 'instagram': {
      const { InstagramConnector } = await import('./instagram/instagram-connector.js')
      return new InstagramConnector()
    }
    case 'linkedin': {
      const { LinkedInConnector } = await import('./linkedin/linkedin-connector.js')
      return new LinkedInConnector()
    }
    default:
      throw new Error(`Connector not yet implemented: ${platform}`)
  }
}
