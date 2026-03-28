# agent-tools Integration Pattern

## Status: DONE_WITH_CONCERNS

`buildConnectorTools(agentId, deps)` is ready and correct, but it is **not yet wired into the workflow task runner**.

---

## What was fixed

| Problem | Fix |
|---|---|
| `create_draft` missing `media_urls_json`, raw SQL INSERT | Delegated to `approvalFlow.createDraft()` which handles the column |
| No Discord notification via ApprovalFlow | `createApprovalFlow` sends Discord notification inside `createDraft` |
| Missing `approve_draft`, `reject_draft`, `list_pending_drafts` | Added all three tools |
| `ConnectorToolDeps` missing `publishViaConnector` / `onSheetsLog` | Interface updated to match `ApprovalFlowDeps` |

---

## Where injection was NOT found

The workflow architecture launches agents as CLI subprocesses via:

```
server/modules/workflow/orchestration/execution-start-task.ts
  → startTaskExecutionForAgent(taskId, execAgent, deptId, deptName)
  → spawnCliAgent / launchHttpAgent / launchApiProviderAgent
```

These functions build a **system prompt string** and spawn a child process. There is no per-agent TypeScript tool injection point at this level — tools are either:

1. **CLI built-ins** passed via `--tools=` argv (Claude Code tools)
2. **HTTP agent tools** provided through `createSocialTools` / `createGoogleSheetsTools` in `server/modules/workflow/agents/providers.ts` — these are raw API call helpers, not the `buildConnectorTools` factory

The `buildConnectorTools` factory is designed for programmatic (in-process) agent tool injection, but the current agents are out-of-process CLI agents.

---

## Recommended injection approach

The cleanest integration point is `startTaskExecutionForAgent` in:
`server/modules/workflow/orchestration/execution-start-task.ts`

At the point where `taskData.department_id` is resolved (around line 106), add:

```ts
import { buildConnectorTools } from '../../connectors/agent-tools.js'

// After taskData is loaded, before prompt building:
const deptRow = deptId
  ? db.prepare('SELECT slug FROM departments WHERE id = ?').get(deptId) as { slug: string } | undefined
  : undefined

if (deptRow?.slug === 'marketing') {
  // Store connector tools on a per-task registry so the in-process
  // tool dispatcher can forward tool_call events from the agent's
  // streaming output to the right handler.
  const connectorTools = buildConnectorTools(execAgent.id, {
    db: db as any,
    broadcast,
    sendDiscordApprovalNotification: async (draft) => {
      // wire to discord-receiver sendApprovalNotification
      return null // TODO
    },
    publishViaConnector: async (platform, draft) => {
      // wire to connectorRegistry.get(platform).publish(draft)
      const connector = connectorRegistry.get(platform)
      return connector.publish(draft)
    },
  })
  // Register per-task so the tool dispatcher can look up by taskId
  marketingToolRegistry.set(taskId, connectorTools)
}
```

A `marketingToolRegistry: Map<string, ReturnType<typeof buildConnectorTools>>` needs to live on `RuntimeContext` so the streaming output parser can dispatch tool calls to the correct handler.

**Alternatively**: if all Marketing agents run as HTTP/API agents (not CLI), the tools can be injected into the HTTP agent tool list in `providers.ts` with a department check at call time.

---

## Files changed

- `server/connectors/agent-tools.ts` — full replacement with ApprovalFlow delegation + 3 new tools
