// server/connectors/registry.ts
import type { IConnector, ConnectorPlatform } from './types.js'
import type { CredentialStore } from './credential-store.js'

export class ConnectorRegistry {
  private connectors = new Map<ConnectorPlatform, IConnector>()

  register(connector: IConnector): void {
    this.connectors.set(connector.platform, connector)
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
    factory: (platform: ConnectorPlatform) => IConnector,
  ): Promise<void> {
    const saved = credentialStore.loadAll()
    for (const { platform, credentials } of saved) {
      try {
        const connector = factory(platform)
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
 * Add new platforms here when implementing Phase 2.
 */
export function createConnector(platform: ConnectorPlatform): IConnector {
  switch (platform) {
    case 'google-sheets': {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { SheetsConnector } = require('./google-sheets/sheets-connector.js') as typeof import('./google-sheets/sheets-connector.js')
      return new SheetsConnector()
    }
    // Phase 2 platforms added here:
    // case 'x':       { const { XConnector } = require('./x/x-connector.js'); return new XConnector() }
    // case 'reddit':  { const { RedditConnector } = require('./reddit/reddit-connector.js'); return new RedditConnector() }
    default:
      throw new Error(`Unknown connector platform: ${platform}`)
  }
}
