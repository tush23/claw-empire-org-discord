import { describe, it, expect } from 'vitest'
import type { IConnector, ConnectorPlatform, ConnectorCapability, InboundEvent, ContentDraft, ListenConfig } from './types.js'

describe('ConnectorPlatform type', () => {
  it('accepts valid platform values', () => {
    const platforms: ConnectorPlatform[] = ['x', 'reddit', 'google-sheets', 'instagram', 'linkedin', 'threads']
    expect(platforms).toHaveLength(6)
  })

  it('InboundEvent has required fields', () => {
    const event: InboundEvent = {
      id: 'evt_1',
      platform: 'x',
      type: 'dm',
      author: 'testuser',
      content: 'hello',
      metadata: {},
      receivedAt: new Date(),
    }
    expect(event.id).toBe('evt_1')
    expect(event.platform).toBe('x')
  })

  it('ContentDraft has required fields', () => {
    const draft: ContentDraft = {
      id: 'draft_1',
      platform: 'x',
      agentId: 'agent_1',
      taskId: 'task_1',
      content: 'Hello world',
      metadata: {},
    }
    expect(draft.content).toBe('Hello world')
  })

  it('ListenConfig defaults are valid', () => {
    const config: ListenConfig = {
      enableDMs: true,
      enableMentions: false,
      enableKeywords: true,
      keywords: ['lawunbox'],
      pollIntervalMs: 60000,
    }
    // Just verify the object is correctly typed and constructed
    expect(config.enableDMs).toBe(true)
    expect(config.keywords).toEqual(['lawunbox'])
  })
})
