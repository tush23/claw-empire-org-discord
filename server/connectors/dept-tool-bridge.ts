// server/connectors/dept-tool-bridge.ts

export interface ToolSchema {
  name: string
  description: string
  parameters: {
    type: 'object'
    properties: Record<string, { type: string; description?: string }>
    required?: string[]
  }
}

export interface ToolCall {
  tool: string
  params: Record<string, unknown>
  callId?: string
}

/**
 * Generates a tool schema list from a plain object of async functions.
 * Parameters are inferred as `string` type by default — agents will pass
 * values as strings; server code should coerce as needed.
 */
export function buildToolSchema(tools: Record<string, (...args: any[]) => any>): ToolSchema[] {
  return Object.keys(tools).map((name) => ({
    name,
    description: `Call the ${name} tool`,
    parameters: {
      type: 'object' as const,
      properties: {},
    },
  }))
}

/**
 * Parses a single line of agent stdout for a tool call.
 * Agents emit tool calls as: {"__tool_call":true,"tool":"name","params":{...},"callId":"..."}
 */
export function parseToolCall(line: string): ToolCall | null {
  try {
    const trimmed = line.trim()
    if (!trimmed.startsWith('{')) return null
    const obj = JSON.parse(trimmed)
    if (obj.__tool_call !== true || typeof obj.tool !== 'string') return null
    return { tool: obj.tool, params: obj.params ?? {}, callId: obj.callId }
  } catch {
    return null
  }
}

/**
 * Formats a tool result as text to inject into the agent's next prompt turn.
 */
export function formatToolResult(toolName: string, result: unknown, callId?: string): string {
  return `[TOOL_RESULT${callId ? ` callId=${callId}` : ''} tool=${toolName}]\n${JSON.stringify(result, null, 2)}\n[/TOOL_RESULT]`
}

/**
 * Builds the system prompt block listing available tools.
 */
export function buildToolsPromptBlock(schemas: ToolSchema[]): string {
  if (schemas.length === 0) return ''
  return [
    '## Department Tools Available',
    'You may call department tools by emitting a JSON line to stdout:',
    '{"__tool_call":true,"tool":"<tool_name>","params":{...},"callId":"<unique_id>"}',
    'Wait for the TOOL_RESULT injection before continuing.',
    '',
    '### Available Tools:',
    ...schemas.map((s) => `- **${s.name}**: ${s.description}`),
  ].join('\n')
}
