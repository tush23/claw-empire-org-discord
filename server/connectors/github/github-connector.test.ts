// server/connectors/github/github-connector.test.ts
import { describe, it, expect } from 'vitest'
import { GitHubConnector } from './github-connector.ts'

describe('GitHubConnector', () => {
  it('has correct platform and capabilities', () => {
    const c = new GitHubConnector()
    expect(c.platform).toBe('github')
    expect(c.capabilities).toContain('read')
    expect(c.capabilities).toContain('write')
  })

  it('healthCheck returns error when not connected', async () => {
    const c = new GitHubConnector()
    const h = await c.healthCheck()
    expect(h.status).toBe('error')
  })
})
