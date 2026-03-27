import { describe, it, expect, beforeEach, vi } from 'vitest'
import { ConnectorRegistry } from './registry.js'
import type { IConnector, ConnectorPlatform, ConnectorHealth } from './types.js'

function makeStubConnector(platform: ConnectorPlatform): IConnector {
  return {
    platform,
    capabilities: ['publish'],
    connect: vi.fn().mockResolvedValue(undefined),
    disconnect: vi.fn().mockResolvedValue(undefined),
    healthCheck: vi.fn().mockResolvedValue({ status: 'healthy', lastCheckedAt: new Date() } as ConnectorHealth),
  }
}

describe('ConnectorRegistry', () => {
  let registry: ConnectorRegistry

  beforeEach(() => {
    registry = new ConnectorRegistry()
  })

  it('registers and retrieves a connector', () => {
    const connector = makeStubConnector('x')
    registry.register(connector)
    expect(registry.get('x')).toBe(connector)
  })

  it('throws when getting unregistered platform', () => {
    expect(() => registry.get('reddit')).toThrow('Connector not registered: reddit')
  })

  it('isConnected returns false before register, true after', () => {
    expect(registry.isConnected('x')).toBe(false)
    registry.register(makeStubConnector('x'))
    expect(registry.isConnected('x')).toBe(true)
  })

  it('unregister removes the connector', () => {
    registry.register(makeStubConnector('x'))
    registry.unregister('x')
    expect(registry.isConnected('x')).toBe(false)
  })

  it('getAll returns all registered connectors', () => {
    registry.register(makeStubConnector('x'))
    registry.register(makeStubConnector('reddit'))
    expect(registry.getAll()).toHaveLength(2)
  })

  it('bootstrap reconnects saved connectors via factory', async () => {
    const connector = makeStubConnector('x')
    const factory = vi.fn().mockReturnValue(connector)
    const credentialStore = {
      loadAll: vi.fn().mockReturnValue([
        { platform: 'x' as ConnectorPlatform, credentials: { accessToken: 'tok', scopes: [], accountHandle: '@u' } }
      ])
    } as any

    await registry.bootstrap(credentialStore, factory)

    expect(factory).toHaveBeenCalledWith('x')
    expect(connector.connect).toHaveBeenCalledWith(expect.objectContaining({ accessToken: 'tok' }))
    expect(registry.isConnected('x')).toBe(true)
  })

  it('bootstrap skips platform when factory throws', async () => {
    const factory = vi.fn().mockImplementation(() => { throw new Error('not implemented') })
    const credentialStore = {
      loadAll: vi.fn().mockReturnValue([
        { platform: 'instagram' as ConnectorPlatform, credentials: { accessToken: 'tok', scopes: [], accountHandle: '@u' } }
      ])
    } as any

    // Should not throw
    await expect(registry.bootstrap(credentialStore, factory)).resolves.toBeUndefined()
    expect(registry.isConnected('instagram')).toBe(false)
  })
})
