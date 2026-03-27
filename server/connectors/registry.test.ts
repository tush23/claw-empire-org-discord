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
})
