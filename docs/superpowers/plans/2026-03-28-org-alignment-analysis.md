# Org Alignment Analysis — 2026-03-28

> Pre-execution audit of the autonomous org plan. Documents flow, alignment gaps, and required corrections before implementation begins.

---

## How the Org System Actually Works (End-to-End)

```
CEO (you) → Task Created → Auto-assign to Agent in Department
     ↓
Agent spawned as CLI subprocess (Claude/Codex/Gemini)
     ↓
Agent executes in isolated git worktree
     ↓
Agent emits subtask_update + cli_output events (WebSocket → Frontend)
     ↓
On complete → task marked done, worktree merged, task_report generated
     ↓
For Marketing agents: connector tools available (create_draft → approval → publish)
     ↓
WebSocket events → Dashboard updates in real-time
```

**Critical architectural fact the plan missed:** Agent tools (`buildConnectorTools`) are TypeScript functions built at the server level, but agents run as **external CLI subprocesses**. The tools are NOT automatically available to agents. There is a `server/connectors/agent-tools-README.md` documenting this gap. The plan's Phase 4 dept tools will have the same problem unless the injection mechanism is built first.

---

## Alignment: Plan vs Reality

### Phase 1 — Dashboard v2

| Plan Assumption | Reality | Issue? |
|---|---|---|
| `/api/stats` exists with dept data | ✅ exists in `settings-stats.ts` | Fine |
| `Dashboard.tsx` is composable | ✅ 9KB component with clear sections | Fine |
| `src/api.ts` has fetch helpers | ✅ REST client exists | Fine |
| `settings-stats.test.ts` exists | ❓ Unknown — plan assumes it does | Verify before modify |
| `node:sqlite DatabaseSync` in tests | ✅ used throughout | Fine |

**Missing:** The plan adds velocity/bottleneck endpoints but the `tasks` table has `completed_at` as a column — need to verify it actually exists in the schema.

### Phase 2 — Org Intelligence ("How does this work?")

| Plan Assumption | Reality | Issue? |
|---|---|---|
| `server/modules/routes.ts` exists for route registration | ❌ Routes registered in `lifecycle.ts` directly | **Plan is wrong** |
| `"org-guide"` not in View union | ✅ confirmed missing from `src/app/types.ts` | Fine |
| `AppMainLayout.tsx` has view switch | ✅ confirmed | Fine |
| `Sidebar.tsx` has nav items | ✅ confirmed | Fine |
| Dept topology can come from DB | ✅ `departments` + `agents` + `tasks` tables have everything | Fine |

**Problem:** There is no `server/modules/routes.ts`. Routes are bootstrapped inside `lifecycle.ts`. All route registration tasks must reference `lifecycle.ts`.

### Phase 3 — Org-Wide Action Audit

| Plan Assumption | Reality | Issue? |
|---|---|---|
| `schema-loader.ts` to register new schemas | ❓ Unclear how schemas are currently loaded | Verify loader pattern |
| `org_action_log` table doesn't exist | ✅ confirmed missing | Fine |
| `entity_ledger` table exists (similar pattern) | ✅ present but different purpose | Need separate table |
| Audit writes can hook into lifecycle | ✅ lifecycle.ts is 25KB — can add calls | Fine |

### Phase 4 — Department Tool Connectors

| Plan Assumption | Reality | Issue? |
|---|---|---|
| GitHub connector mirrors X connector | ✅ X connector is complete blueprint | Fine |
| `createConnector` factory in `registry.ts` | ✅ exists at lines 76-103 | Fine |
| Connector routes in `connectors.ts` | ✅ exists (599 lines) | Fine |
| **Agent tool injection into CLI subprocess** | ❌ UNRESOLVED ARCHITECTURE GAP | **Critical** |

**Critical Gap:** The plan creates `buildGitHubTools`, `buildQATools`, `buildOpsTools` but there is no mechanism to pass these tool functions to CLI subprocess agents. Must build the tool injection bridge before Phase 4 tools are useful.

### Phase 5 — Self-Documenting Org

| Plan Assumption | Reality | Issue? |
|---|---|---|
| Can read dept/agent/task data | ✅ all in DB | Fine |
| `org.ts` route file created in Phase 2 | ✅ sequential dependency | Fine |
| `"docs"` not in View union | ✅ confirmed missing | Fine |

No major issues.

### Phase 6 — Fixes & Completions

| Plan Assumption | Reality | Issue? |
|---|---|---|
| Duplicate route at line 559 of connectors.ts | ✅ confirmed | Fine |
| `DraftApprovalQueue.tsx` exists | ✅ but it's a directory `draft-approval-queue/`, not a `.tsx` file | Path is wrong |
| `refreshXToken` exists | ✅ in x-auth.ts | Fine |
| `refreshRedditToken` exists | ✅ in reddit-auth.ts | Fine |

---

## What's Missing From the Plan

### M1: Route Registration Pattern is Wrong
The plan says modify `server/modules/routes.ts` to register `registerOrgRoutes`. This file doesn't exist. Express routers are mounted in `lifecycle.ts`. All tasks referencing this must point to `lifecycle.ts` instead.

### M2: Agent Tool Injection Bridge (Critical)
Phase 4 dept connectors produce agent tool functions that can never reach CLI subprocess agents. Need a mechanism — likely via `RuntimeContext.deptToolRegistry` or prompt injection — to make tools available per-dept. This should be **Task 0** or a prerequisite.

### M3: Schema Bootstrap Pattern Unknown
The plan creates `org-audit-schema.ts` and references `schema-loader.ts`. Need to verify whether schemas are registered via a central loader or directly `db.exec()`'d in lifecycle. The plan may need to modify `lifecycle.ts` instead of a loader file.

### M4: Marketing Hub View Missing from View Union
The plans assumes Marketing/Growth is "done." But there is no `"marketing"` or `"hub"` in the View union. Current views: `office`, `agents`, `dashboard`, `tasks`, `skills`, `settings`, `system-console`, `connectors`. The Marketing Hub view is missing from sidebar navigation.

### M5: `DraftApprovalQueue` Location Wrong
Explore found `src/components/draft-approval-queue/` (a directory). The plan references `src/components/DraftApprovalQueue.tsx`. Correct path before execution.

### M6: ConnectorStatusBar Needs Platform Discovery
`ConnectorStatusBar` needs a `GET /api/connectors` list endpoint to discover which platforms are active. The plan doesn't define this endpoint.

### M7: i18n Labels Not Wired for New Views
`useAppLabels.ts` manages sidebar i18n labels. Adding `"org-guide"` and `"docs"` to View union without wiring labels will show blank/broken text in the UI.

### M8: No Animated "How It Works" Flow
The user asked for a feature that explains "how the org system works." The plan adds topology map and dept guides but no narrative animated flow walkthrough showing what happens step-by-step when a task is created → assigned → executed → completed.

### M9: Bottleneck Query Needs Clarification
The plan defines "bottleneck" as tasks stuck >4h. The `tasks` table has `updated_at` (not a `stuck_since` field). The query must use `updated_at` with `status IN ('in_progress', 'planned', 'collaborating')`.

### M10: No WebSocket Event for Org Actions
Phase 3 adds `org_action_log` writes but no new `org_action` WS event. `OrgActionTimeline` would need polling or a new event type added to WSEventType union.

---

## Required Plan Corrections

1. **Fix route registration** — Replace all "Modify `server/modules/routes.ts`" with "Mount router in `server/modules/lifecycle.ts`"
2. **Add Phase 0 task** — Agent tool injection bridge (inject dept tools into task execution context based on dept slug)
3. **Fix schema bootstrap** — Verify and use the actual schema loading pattern from `lifecycle.ts`
4. **Fix `DraftApprovalQueue` path** — `src/components/draft-approval-queue/` (directory, find entry file)
5. **Add WS event `org_action`** to Phase 3 for real-time timeline
6. **Add i18n label wiring** for `org-guide` and `docs` views
7. **Add Marketing Hub view** to View union and sidebar navigation
8. **Add animated flow walkthrough** to Phase 2 OrgGuidePanel
9. **Add `GET /api/connectors` endpoint** for ConnectorStatusBar to discover active connectors

---

## Current Implementation Status Summary

### Fully Implemented
- Core org/dept system (departments, agents, roles, tasks)
- Task CRUD and execution flow (CLI, HTTP, API agent modes)
- Agent spawning in isolated git worktrees
- WebSocket real-time sync (24 event types)
- Connector framework + X, Reddit, Google Sheets (fully working)
- Approval flow for draft content
- Subtask delegation across departments
- OAuth for X, Reddit, GitHub, Google
- Dashboard with basic performance metrics
- Meeting minutes and review workflow
- Marketing calendar polling (hourly)
- Skill learning system
- Multilingual support (EN, KO, JA, ZH)

### Partially Implemented
- Instagram connector — stub exists, auth chain incomplete
- LinkedIn connector — stub exists, auth chain incomplete
- Marketing Lead CRM — schema defined, scoring logic minimal
- Marketing bulk staging — schema defined, import workflow limited
- Research/search connector — partial feature set

### Missing (Plan will add)
- Org velocity & bottleneck metrics
- Department topology / "how it works" view
- Org action audit log
- GitHub connector (Dev dept tools)
- QA test run tracker
- Ops system health connector
- Self-documenting org (Markdown generation)
- Marketing Hub view in sidebar
- WebSocket event for org actions
- Agent tool injection bridge for CLI subprocesses
