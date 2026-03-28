// server/connectors/dept-tool-bridge.test.ts
import { describe, it, expect } from 'vitest'
import { buildToolSchema, parseToolCall, formatToolResult } from './dept-tool-bridge.ts'

describe('buildToolSchema', () => {
  it('generates JSON schema from tool map', () => {
    const tools = {
      get_repo_info: async (p: { owner: string; repo: string }) => ({ stars: 0 }),
    }
    const schema = buildToolSchema(tools)
    expect(schema).toHaveLength(1)
    expect(schema[0].name).toBe('get_repo_info')
    expect(schema[0].parameters).toHaveProperty('properties')
  })
})

describe('parseToolCall', () => {
  it('extracts tool call from agent stdout line', () => {
    const line = JSON.stringify({ __tool_call: true, tool: 'get_repo_info', params: { owner: 'acme', repo: 'app' } })
    const result = parseToolCall(line)
    expect(result).not.toBeNull()
    expect(result!.tool).toBe('get_repo_info')
    expect(result!.params).toEqual({ owner: 'acme', repo: 'app' })
  })

  it('returns null for non-tool-call lines', () => {
    expect(parseToolCall('regular log output')).toBeNull()
  })
})

describe('formatToolResult', () => {
  it('formats result as injectable prompt text', () => {
    const text = formatToolResult('get_repo_info', { stars: 42 })
    expect(text).toContain('get_repo_info')
    expect(text).toContain('42')
  })
})
