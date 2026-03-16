# Phase 2: Dynamic Intent Detection and Meeting Gating
## Verified Plan — Cross-Referenced Against Actual Code

**Date:** 2026-03-16
**Branch:** `ppm_v3`

---

## Section 1: Issue Verification (Code Evidence)

### Issue 1 ✅ CONFIRMED — `shouldTreatDirectChatAsTask` fires for informational queries

**File:** `server/modules/routes/collab/direct-chat-intent-utils.ts` line 11

`taskKeywords` regex includes `report`, `check`, `review`, `audit`, `analyze`, `analysis` as bare flat keywords.

"project report?" → hits `report` → returns `true` → `useTaskFlow = true` in `scheduleAgentReply`.

**The cascading consequence:** In `direct-chat-handlers.ts` the structure is:
```
let useTaskFlow = shouldTreatDirectChatAsTask(...)   ← PRIMARY gate (too broad)
if (!useTaskFlow) {
  classifyDirectChatIntentWithModel(...)              ← LLM only called when useTaskFlow=false
}
```
When `shouldTreatDirectChatAsTask` returns `true` (which it does for "project report?"), **the LLM is never consulted** and the message goes straight to task creation.

---

### Issue 2 ✅ CONFIRMED — `isProjectProgressInquiry` misses gap patterns

**File:** `server/modules/routes/collab/direct-chat-intent-utils.ts` lines 35–59

Requires compound constructions like `(project|task).*(status|progress)` plus a `projectScopeHints` match. These inputs all return `false`:
- "project report?" — neither pattern group matches
- "what tasks are open?" — no match
- "any task available?" — no match
- "pending tasks?" — no match
- "what blockers do we have?" — no match

---

### Issue 3 ✅ CONFIRMED — LLM classifier has only 3 labels and is used as fallback, not primary gate

**File:** `server/modules/routes/collab/direct-chat-handlers.ts` lines 32, 109

```typescript
type DirectChatIntentLabel = "progress_report" | "task_delegation" | "casual_chat";
```
And: `if (messageType !== "chat") return null;` — LLM only runs for "chat" type.

Gap: "what tasks are open?" reaching the LLM (when it can) maps to `casual_chat` because `task_list` label doesn't exist. Result: goes to `runDirectReplyExecution()` instead of a structured reply.

---

### Issue 4 ✅ CONFIRMED — No meeting policy for direct-chat task escalations

**File:** `server/modules/routes/collab/direct-chat-task-flow.ts` line 212

```typescript
deps.handleTaskDelegation(agent, taskMessage, "", taskOptions);
```

`taskOptions` coming from `scheduleAgentReply` never sets `skipPlannedMeeting: true`. In `task-delegation.ts` line 385: `if (skipPlannedMeeting)` → skip; else → `startPlannedApprovalMeeting()`. Direct-chat requests always open meetings because the policy flag is never set.

---

### Issue 5 ✅ CONFIRMED — No `task_list` or `blocker_summary` reply modes

**File:** `server/modules/routes/collab/direct-chat-progress-summary.ts`

Only exports `buildProjectProgressSummary` and `sendProjectProgressReply`. Format: PROJECT / TOTAL / COMPLETION % / STATUS / RECENT UPDATES. No task_list or blocker_summary modes exist.

---

### Issue 6 ❌ NOT A BUG — `task_assign` messageType edge case

`shouldTreatDirectChatAsTask` line 2: `if (messageType === "task_assign") return true;` — correct. Task assign messages are programmatic delegations, never informational queries. No fix needed.

---

### What the Original Plan Had Wrong

| Original Claim | Reality |
|---------------|---------|
| "meeting-policy.ts is optional" | Must be required — only way to make meeting policy testable |
| "Make LLM classifier the primary gate unconditionally" | Wrong for `task_assign` type — narrowing `shouldTreatDirectChatAsTask` is the correct root fix |
| "Need 8-intent enum" | Overkill — only 2 new labels needed (`task_list`, `blocker_summary`) to close the actual gap |
| "`buildProjectStatusReply(mode)` maybe add" | Required, not maybe |
| "`task_assign` messageType is a bug" | Not a bug — programmatic path should stay as-is |

---

## Section 2: Correct Solutions

### Fix A — Narrow `shouldTreatDirectChatAsTask` (root fix)

**Remove from `taskKeywords` flat regex:** `check`, `review`, `audit`, `analyze`, `analysis`, `report`

These words remain covered by the compound clauses (lines 20–30) where they require action verbs or software context. Bare occurrences will no longer fire.

**Verify no regression:**
- "소스코드 리뷰 보고서 작성해줘" → still `true` (hits `requestTone` "해줘" + length ≥ 12)
- "implement auth fix" → still `true` (hits `fix`, `implement`)
- "please analyze security vulnerabilities in the codebase" → still `true` (hits `requestTone` + `analysisRequestVerb` + `softwareContext`)
- "project report?" → now `false` ✅
- "review?" → now `false` ✅

---

### Fix B — Expand `isProjectProgressInquiry` to cover gap patterns

Add to `progressPatterns`:
```
/(what|any|open|pending)\s+tasks?(\s+are\s+(open|available|pending|there))?/i
/(tasks?\s+(open|available|pending|left|remaining))/i
/(pending\s+tasks?|open\s+tasks?|available\s+tasks?)/i
/(what|any|current)\s+blockers?/i
/(blockers?\s*(있어|있나요|알려줘))/i
/(블로커|미해결)/i   ← Korean
/project\s+report\s*[?]*/i  ← catches "project report?"
```

All of these ask about existing state, not requesting execution.

---

### Fix C — Expand `DirectChatIntentLabel` with 2 new labels

```typescript
type DirectChatIntentLabel =
  | "progress_report"
  | "task_list"
  | "blocker_summary"
  | "task_delegation"
  | "casual_chat";
```

Update LLM prompt to add:
- `task_list`: asking which tasks exist, what tasks are open, what work is pending, listing current tasks
- `blocker_summary`: asking about blockers, what is blocked, what issues are preventing progress

Rule to add to prompt: **"If the message is asking for information about existing state (what tasks, what blockers, current progress), never classify as task_delegation."**

Update `scheduleAgentReply` routing block to treat `task_list` and `blocker_summary` identically to `progress_report` (all route to `sendProjectProgressReply`).

---

### Fix D — Create `direct-chat-meeting-policy.ts` (REQUIRED, not optional)

```typescript
// server/modules/routes/collab/direct-chat-meeting-policy.ts

/**
 * Evaluates meeting policy for direct-chat originated task escalations.
 * Real-time CEO direct messages skip the planned approval meeting.
 * Meeting flow is designed for async structured planning sessions, not live chat.
 */
export function evaluateDirectChatMeetingPolicy(): {
  skipPlannedMeeting: boolean;
  skipPlanSubtasks: boolean;
} {
  return { skipPlannedMeeting: true, skipPlanSubtasks: false };
}
```

Pure, stateless, testable. No parameters needed for Phase 2.

---

### Fix E — Integrate meeting policy in `direct-chat-task-flow.ts`

At line 212, replace:
```typescript
deps.handleTaskDelegation(agent, taskMessage, "", taskOptions);
```
with:
```typescript
const meetingPolicy = evaluateDirectChatMeetingPolicy();
deps.handleTaskDelegation(agent, taskMessage, "", { ...taskOptions, ...meetingPolicy });
```
Immutable — creates new object, does not mutate `taskOptions`.

---

### Fix F — Add `buildProjectStatusReply(mode)` to `direct-chat-progress-summary.ts`

New export:
```typescript
export async function buildProjectStatusReply(
  deps: ProgressSummaryDeps,
  agent: AgentRow,
  ceoMessage: string,
  options: ProgressOptions,
  mode: "progress_summary" | "task_list" | "blocker_summary"
): Promise<{ lang: string; content: string; projectFound: boolean }>
```

- `"progress_summary"` — existing behavior (PROJECT / TOTAL / COMPLETION % / STATUS / RECENT UPDATES)
- `"task_list"` — reuses `loadProjectProgressTasks`, filters non-done/non-cancelled, returns numbered open task list, no completion % header
- `"blocker_summary"` — filters `status = "pending"` tasks, formats as BLOCKERS / AT RISK header

`sendProjectProgressReply` gets optional `mode` parameter (defaults to `"progress_summary"` for backward compatibility).

---

## Section 3: Corrected Call Order in `scheduleAgentReply()`

```
[Early exits: offline check, pending binding state machine]

A. isProjectProgressInquiry(ceoMessage, messageType)?   ← EXPANDED patterns
   → YES → sendProjectProgressReply → RETURN
   (catches: status/progress/update AND task_list queries AND blocker queries AND "project report?")

B. let useTaskFlow = shouldTreatDirectChatAsTask(ceoMessage, messageType)
   ← NARROWED: bare "report"/"check"/"review"/"analyze" no longer match
   ← Still true for: task_assign type, action verbs (fix/implement/run/debug), compound phrases

C. if (!useTaskFlow && messageType === "chat"):
   modelIntent = await classifyDirectChatIntentWithModel(...)
   ← EXPANDED labels: now returns task_list/blocker_summary too

   if (modelIntent is "progress_report" | "task_list" | "blocker_summary"):
     sendProjectProgressReply → RETURN

   if (modelIntent === "task_delegation"):
     useTaskFlow = true

D. if (!useTaskFlow):
   contextual = resolveContextualTaskMessage(...)   ← unchanged
   if (contextual): useTaskFlow = true, taskMessage = contextual

E. if (useTaskFlow):
   → task flow → runTaskFlowWithResolvedProject(...)
                 → handleTaskDelegation({ ...opts, skipPlannedMeeting: true })
                   ← MEETING POLICY INJECTED HERE

F. else:
   → runDirectReplyExecution()   ← unchanged
```

**Key invariant:** A message like "project report?" now fails at step A (caught by expanded `isProjectProgressInquiry`), never reaching step B. Even if it slipped past A, step B now returns `false` (bare "report" removed), reaching the LLM at step C which correctly returns `progress_report`.

---

## Section 4: File Changes Summary

| File | Type | Change |
|------|------|--------|
| `direct-chat-intent-utils.ts` | MODIFY | Remove `check/review/audit/analyze/analysis/report` from flat `taskKeywords`; add gap patterns to `isProjectProgressInquiry` |
| `direct-chat-handlers.ts` | MODIFY | Add `task_list`/`blocker_summary` to label type; update LLM prompt; update routing block |
| `direct-chat-meeting-policy.ts` | NEW FILE | Pure `evaluateDirectChatMeetingPolicy()` function |
| `direct-chat-task-flow.ts` | MODIFY | Import policy; spread into `handleTaskDelegation` call at line 212 |
| `direct-chat-progress-summary.ts` | MODIFY | Add `buildProjectStatusReply(mode)` export; optional `mode` param on `sendProjectProgressReply` |

---

## Section 5: Test Plan

### `direct-chat.normalize.test.ts` — additions

**Narrowing regression tests (must turn false after fix):**
```
shouldTreatDirectChatAsTask("project report?", "chat")         → false
shouldTreatDirectChatAsTask("current progress report", "chat") → false
shouldTreatDirectChatAsTask("can you check?", "chat")          → false
shouldTreatDirectChatAsTask("review?", "chat")                 → false
shouldTreatDirectChatAsTask("analyze the situation", "chat")   → false
```

**No regression on legitimate tasks:**
```
shouldTreatDirectChatAsTask("please analyze security issues in the codebase", "chat") → true
shouldTreatDirectChatAsTask("소스코드 리뷰 보고서 작성해줘", "chat")                    → true
shouldTreatDirectChatAsTask("I need a full design review report", "chat")             → true
shouldTreatDirectChatAsTask("implement the auth fix", "chat")                         → true
shouldTreatDirectChatAsTask("fix the validation bug", "chat")                         → true
```

**Expanded `isProjectProgressInquiry` tests:**
```
isProjectProgressInquiry("what tasks are open?")       → true
isProjectProgressInquiry("any task available?")        → true
isProjectProgressInquiry("pending tasks?")             → true
isProjectProgressInquiry("what blockers do we have?")  → true
isProjectProgressInquiry("current blockers?")          → true
isProjectProgressInquiry("project report?")            → true
```

### `direct-chat-meeting-policy.test.ts` — NEW

```
evaluateDirectChatMeetingPolicy() → { skipPlannedMeeting: true, skipPlanSubtasks: false }
// Result is a new object each call (immutable, not singleton):
evaluateDirectChatMeetingPolicy() !== evaluateDirectChatMeetingPolicy()  → true (different refs)
```

### `direct-chat-handlers.test.ts` — additions

```
// Informational query must not create task:
scheduleAgentReply(agent, "project report?", "chat", opts)
  → assert: no tasks row inserted
  → assert: no pending_agent_actions created

// task_list LLM label routes to progress reply, not task:
runAgentOneShot mock returns "task_list"
scheduleAgentReply(agent, "what tasks are open?", "chat", opts)
  → assert: no tasks row inserted

// meeting policy injection:
scheduleAgentReply(agent, "implement the auth fix", "chat", opts with project)
  → capture handleTaskDelegation mock args
  → assert: args[3].skipPlannedMeeting === true
```

### `direct-chat-progress-summary.test.ts` — additions

```
// task_list mode:
buildProjectStatusReply(deps, agent, "", opts, "task_list")
  with tasks: in_progress(1), review(1), done(1)
  → content contains in_progress and review tasks
  → content does NOT contain "COMPLETION:"

// blocker_summary mode:
buildProjectStatusReply(deps, agent, "", opts, "blocker_summary")
  with tasks: in_progress(1), pending(2), done(1)
  → content shows 2 pending tasks
  → content contains blocker/pending header keyword
```

---

## Section 6: Implementation Order

| Step | File | What | Depends On |
|------|------|------|------------|
| 1 | `direct-chat-intent-utils.ts` | Narrow `shouldTreatDirectChatAsTask` keyword regex | Nothing |
| 2 | `direct-chat-intent-utils.ts` | Expand `isProjectProgressInquiry` gap patterns | Nothing |
| 3 | `direct-chat-meeting-policy.ts` | Create new file with `evaluateDirectChatMeetingPolicy()` | Nothing |
| 4 | `direct-chat-task-flow.ts` | Import + inject meeting policy at `handleTaskDelegation` call | Step 3 |
| 5 | `direct-chat-handlers.ts` | Add 2 new labels, update LLM prompt, update routing block | Steps 1, 2 |
| 6 | `direct-chat-progress-summary.ts` | Add `buildProjectStatusReply(mode)` export | Nothing |
| 7 | Tests for all above | Write tests first (RED) per step, implement (GREEN), verify | Each step |
| 8 | `npm run build` | Build verification | All steps |

Steps 1, 2, 3, 6 have no dependencies on each other and can be done in parallel.

---

## Section 7: Expected Outcomes After Fix

| Input | Before Fix | After Fix |
|-------|-----------|-----------|
| "project report? @CEO Agent" | Creates task (misclassified) | Returns progress summary |
| "any task available for current project?" | Creates task (misclassified) | Returns task list |
| "what blockers do we have?" | Routes to casual chat | Returns blocker summary |
| "implement the current validation fix" | Creates task + opens meeting | Creates task, skips meeting |
| "run a kickoff meeting for this project" | Creates task + opens meeting | Creates task + opens meeting (still valid) |
| "소스코드 리뷰 보고서 작성해줘" | Creates task ✅ | Creates task ✅ (no regression) |
| "please analyze security issues in the codebase" | Creates task ✅ | Creates task ✅ (no regression) |
