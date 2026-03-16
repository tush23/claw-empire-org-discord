# Claw Empire — ppm_v3 Branch: Full Status Audit Report

**Date:** 2026-03-16 (updated after implementation)
**Branch:** `ppm_v3`
**Scope:** All conductor/ plans cross-referenced against verified code state

---

## Context

This report audits the `ppm_v3` branch against every plan in `conductor/`. The branch
implements a multi-phase stabilization covering Discord reliability, memory/context enrichment,
and persistent agent interaction state. Code was read directly to verify every claim.

---

## 1. Status Matrix — Plan vs Verified Code

| # | Plan Source | Claim | Verified Code State | Status |
|---|-------------|-------|---------------------|--------|
| 1 | master-plan-implementation-summary | Discord 1024-char field splitting | `buildRichEmbed` splits with 1020-char chunks + "(cont.)" labels | ✅ COMPLETE |
| 2 | master-plan-implementation-summary | Global 6000-char embed limit | Fixed: fields trimmed bottom-up first; description only trimmed as last resort | ✅ COMPLETE |
| 3 | master-plan-implementation-summary | `fetchWithDiscordRetry` rate-limit wrapper | Now exported; applied to `sendDiscordMessage`, `sendDiscordTyping`, `postEmbeds`, `sendMessengerWake` | ✅ COMPLETE |
| 4 | master-plan-implementation-summary | `safeTruncate` utility | Implemented; avoids mid-word, closes code blocks; JSON heuristic naive | ✅ COMPLETE |
| 5 | master-plan-implementation-summary | Skill injection | Fixed: loops all agent skills, joins with `---` separator | ✅ COMPLETE |
| 6 | master-plan-implementation-summary | Learning patterns (`agent_learning_patterns`) | Top-5 by frequency+recency injected as `[Learned Best Practices]` | ✅ COMPLETE |
| 7 | fix-discord-data-loss | 401 fix — token decryption | `decryptMessengerTokenForRuntime` applied for global + per-session tokens | ✅ COMPLETE |
| 8 | fix-discord-data-loss | `isProjectProgressInquiry` before `shouldTreatDirectChatAsTask` | Ordering confirmed at lines 472→495 | ✅ COMPLETE |
| 9 | fix-discord-data-loss | Remove aggressive truncation in broadcast | `formatMessengerBroadcastContent` returns content directly; dead helper remains | ✅ COMPLETE |
| 10 | memory-notification-stabilization-v3 | `pending_agent_actions` DB table | Schema defined; upsert/get/delete confirmed in `direct-chat-handlers.ts` | ✅ COMPLETE |
| 11 | memory-notification-stabilization-v3 | Exponential backoff in `discord-receiver.ts` | `backoffMultiplier` 1.5x ramp, capped 10x; rate-limit uses `retry_after` | ✅ COMPLETE |
| 12 | memory-notification-stabilization-v3 | Attachment awareness | `proxy_url` appended as `[Attachment: name](url)` markdown | ✅ COMPLETE |
| 13 | memory-notification-stabilization-v3 | Fuzzy name matching in `session-agent-routing.ts` | `isNameMatch` case-insensitive fallback confirmed | ✅ COMPLETE |
| 14 | memory-notification-stabilization-v3 | CEO announcement with recent projects | Last 3 projects queried inline in `generateAnnouncementReply` | ✅ COMPLETE |
| 15 | memory-notification-stabilization-v3 | Universal rich embeds in `queueWake` + `notifyTaskStatus` | Fixed: `notifyTaskStatus` passes status-color (green/yellow/blurple/grey); `sendMessengerWake` uses `meta?.color` | ✅ COMPLETE |
| 16 | master-plan-stabilization | `PromptEnrichmentService` (skills+patterns+memories+convos) | Confirmed in `prompt-enrichment-tools.ts`; used by meetings, task execution, direct replies | ✅ COMPLETE |
| 17 | master-plan-stabilization | `findRelevantMemories` keyword ranking | JS-side TF scoring over 100 candidates in `memory.ts` | ✅ COMPLETE |
| 18 | master-plan-stabilization | Enriched context in task execution | `getEnrichedContext(memoryLimit:15, convLimit:20)` in `execution-start-task.ts` | ✅ COMPLETE |
| 19 | master-plan-stabilization | Enriched context in meeting prompts | `getEnrichedContext(memoryLimit:10, convLimit:15)` in `meeting-prompt-tools.ts` | ✅ COMPLETE |
| 20 | dynamic-intent-and-formatting | LLM-based intent classification | Implemented in `direct-chat-handlers.ts` with `progress_report | task_list | blocker_summary | task_delegation | casual_chat` and regex gating | ✅ COMPLETE |
| 21 | dynamic-intent-and-formatting | Dynamic uppercase-label embed parser | Fixed: `parseMessageForEmbed` now detects uppercase labels dynamically instead of fixed `keys` array | ✅ COMPLETE |

**21 COMPLETE · 0 PARTIAL · 0 PENDING** _(updated 2026-03-16 after P0/P1/P2 implementation)_

---

## 2. Unplanned Gaps — Resolution Status

| # | Location | Issue | Severity | Resolution |
|---|----------|-------|----------|------------|
| G1 | `discord-event-notifier.ts` | `postEmbeds` used raw `fetch` — lifecycle events dropped under rate limiting | P0 | ✅ FIXED — `fetchWithDiscordRetry` exported + imported + used in `postEmbeds` |
| G2 | `gateway/client.ts` `sendMessengerWake` | Discord branch used raw `fetch` — wake notifications unprotected | P0 | ✅ FIXED — replaced with `fetchWithDiscordRetry` |
| G3 | `collab.ts` | `buildMessengerReportSummary` + 3 helpers = 138 lines dead code | P0 | ✅ FIXED — deleted entirely |
| G4 | `discord-event-notifier.ts` | `speechThrottleMap` is in-memory — resets on restart | P2 | ✅ FIXED — persisted via `discord_speech_throttle` table with in-memory fallback |

---

## 3. User Flow Analysis

```
Discord User Message
        │
        ▼
discord-receiver.ts
  ├─ Polls 2.5s active / 6s idle, exponential backoff (1.5x, cap 10x)
  ├─ Resolves @mentions → [[@name]], appends [Attachment: name](proxy_url)
  └─ POST /api/inbox (internal)
        │
        ▼
session-agent-routing.ts
  ├─ Exact targetId match OR fuzzy case-insensitive name fallback
  └─ Resolves agentId from messengerChannels settings
        │
        ▼
collab.ts → scheduleAgentReply()
  ├─ [1] Check pending_agent_actions DB → multi-turn project binding state machine
  │         (ask_kind → ask_existing → ask_new_name → ask_new_path)
  ├─ [2] isProjectProgressInquiry()? ← CHECKED FIRST (ordering fix applied)
  │         YES → sendProjectProgressReply() → markdown report → Discord
  ├─ [3] shouldTreatDirectChatAsTask()?
  │         YES → taskFlow.runTaskFlowWithResolvedProject()
  │                   └─ execution-start-task.ts
  │                       ├─ getEnrichedContext(skills→patterns→memories→convos)
  │                       ├─ buildTaskExecutionPrompt()
  │                       └─ spawnAgent (CLI/API/HTTP)
  └─ [4] fallback → replyRuntime.runDirectReplyExecution() (in-character chat)

Task Completes:
  handleTaskRunComplete()
    → notifyTaskStatus() → emoji + status label + status color
      → queueWake(text, meta{ task_title, agent_status, color })
        └─ Discord: buildRichEmbed({ description, fields:[Status,Task], color: meta.color })
           + fetchWithDiscordRetry() ✅

Agent Lifecycle Events:
  discord-event-notifier.ts → notifyDiscordStep()
    ├─ loadDiscordConfig() [tokens decrypted ✅]
    ├─ Route: agent channel OR named channel
    ├─ buildRichEmbed() + parseMessageForEmbed() [dynamic uppercase labels ✅]
    ├─ meeting_speech throttle persisted via discord_speech_throttle ✅
    └─ postEmbeds() → fetchWithDiscordRetry() ✅

Outbound Agent Messages:
  sendDiscordMessage()
    ├─ parseMessageForEmbed() [dynamic uppercase labels]
    ├─ buildRichEmbed() [1024/6000 limits enforced]
    └─ fetchWithDiscordRetry() ✅
```

---

## 4. Remaining Work — Verified Fixes

### P0 — Critical (silent data loss in production)

---

**P0-A: Add rate-limit retry to `postEmbeds` in `discord-event-notifier.ts`**

Root cause: `fetchWithDiscordRetry` is NOT exported from `gateway/client.ts` (no `export` keyword) and not imported in `discord-event-notifier.ts`.

**Correct fix (2 steps):**
1. `server/gateway/client.ts` ~line 425: add `export` to `fetchWithDiscordRetry`
2. `server/modules/services/discord-event-notifier.ts`:
   - Add import: `import { fetchWithDiscordRetry } from "../../gateway/client.ts";`
   - In `postEmbeds`: replace `const r = await fetch(url, init)` → `const r = await fetchWithDiscordRetry(url, init)`

---

**P0-B: Add rate-limit retry to `sendMessengerWake` Discord branch**

Root cause: `sendMessengerWake` Discord branch (lines 980–987 in `client.ts`) calls raw `fetch`.
`fetchWithDiscordRetry` is in the same file — 1-line change.

```typescript
// Before (~line 984):
const r = await fetch(`https://discord.com/api/v10/channels/...`, opts);

// After:
const r = await fetchWithDiscordRetry(`https://discord.com/api/v10/channels/...`, opts);
```

---

**P0-C: Remove dead code from `collab.ts`**

Confirmed: `buildMessengerReportSummary`, `buildMessengerReportIdentityIntro`, `truncateMessengerText`, `normalizeMessengerTextLine` at lines 296–374 — none exported, none called. Safe to delete.
`formatMessengerBroadcastContent` at lines 376–382 must be kept (it IS called).

---

### P1 — High (degrades operational visibility)

---

**P1-A: `notifyTaskStatus` — status-colored Discord embeds**

Root cause: `notifyTaskStatus` passes plain emoji text to `queueWake`. `sendMessengerWake` wraps in `buildRichEmbed` with hardcoded blurple (`0x5865f2`). Meta fields only appear in footer, not as embed fields.

**Fix:** Extend meta to carry `color`, pass status-appropriate color from `notifyTaskStatus`:

```typescript
// In notifyTaskStatus (client.ts ~line 1080):
const statusColor =
  status === "done"        ? 0x57f287 :  // green
  status === "review"      ? 0xfee75c :  // yellow
  status === "in_progress" ? 0x5865f2 :  // blurple
                             0x99aab5;   // grey

queueWake({
  key: `task:${taskId}:${status}`,
  text: `${emoji} [${label}] ${title}`,
  debounceMs: 5_000,
  meta: { task_title: title, agent_status: label, color: statusColor },
});

// In sendMessengerWake Discord branch:
const embeds = buildRichEmbed({
  description: trimmed,
  color: (meta as any)?.color ?? 0x5865f2,
  meta,
  footerPrefix: "Task Update",
});
```
Also apply P0-B fix (fetchWithDiscordRetry) here.

---

**P1-B: Inject all agent skills, not just `skills[0]`**

Root cause: `prompt-enrichment-tools.ts` reads `skills[0].skill_repo` only.

**Fix:** Loop all skills:
```typescript
const skillBlocks: string[] = [];
for (const s of skills) {
  if (s.skill_repo.startsWith("local/")) {
    const absolutePath = path.join(process.cwd(), s.skill_repo.replace(/^local\//, ""));
    if (fs.existsSync(absolutePath)) {
      skillBlocks.push(fs.readFileSync(absolutePath, "utf-8"));
    }
  }
}
if (skillBlocks.length > 0) {
  skillBlock = `[Assigned Skill Directives]\nYou must adhere to ALL of the following skill templates:\n\n${skillBlocks.join("\n\n---\n\n")}\n`;
}
```

---

**P1-C: Fix embed overflow priority — trim fields before description**

Root cause: `buildRichEmbed` lines 155–172 trims the description first when over 6000 chars. In delegation messages the description IS the task; metadata fields should be trimmed first.

**Fix:** Trim fields bottom-up before touching description:
```typescript
if (mainChars > maxMainChars) {
  let overflow = mainChars - maxMainChars;
  while (safeFields.length > 0 && overflow > 0) {
    const last = safeFields[safeFields.length - 1];
    const fieldSize = last.name.length + last.value.length;
    if (fieldSize <= overflow) {
      overflow -= fieldSize;
      safeFields.pop();
    } else {
      const newValLen = Math.max(0, last.value.length - overflow - 10);
      last.value = last.value.slice(0, newValLen) + "...[trimmed]";
      overflow = 0;
    }
  }
  // Only trim description as last resort
  if (overflow > 0 && description && description.length > overflow + 50) {
    description = description.slice(0, description.length - overflow - 50) + "\n...[truncated]";
  }
}
```

---

### P2 — Medium (quality improvements)

**P2-A: LLM intent classification**
- ✅ Implemented in `server/modules/routes/collab/direct-chat-handlers.ts`
- Uses `runAgentOneShot` to classify ambiguous chat as `progress_report | task_delegation | casual_chat`
- Keeps regex heuristics as fallback to avoid regressions on model failure

**P2-B: Dynamic embed parser**
- ✅ Implemented in `server/modules/services/discord-embed-utils.ts`
- Replaced the fixed label allowlist with dynamic uppercase-label parsing

**P2-C: Persist `speechThrottleMap` to DB**
- ✅ Implemented in `server/modules/services/discord-event-notifier.ts`
- Persists throttle state in `discord_speech_throttle` with in-memory fallback

---

## 5. Risk Assessment

| Risk | Severity | File | Description |
|------|----------|------|-------------|
| `postEmbeds` unprotected from rate-limit | HIGH | `discord-event-notifier.ts` | All 14 lifecycle event notifications silently fail on 429. Requires exporting `fetchWithDiscordRetry` first. |
| `sendMessengerWake` unprotected | HIGH | `gateway/client.ts` | Task status/wake events fail under burst. 1-line fix in same file. |
| Embed overflow trims body before fields | MEDIUM | `discord-embed-utils.ts` | Delegation messages lose instructions while metadata survives. Fix inverts trim priority. |
| Intent routing edge cases | LOW | `direct-chat-handlers.ts` | Regex heuristics still exist, but ambiguous messages now get model-backed classification fallback. |
| Multi-skill silent drop | LOW | `prompt-enrichment-tools.ts` | First skill only; no warning logged. Low-risk loop fix. |
| JSON brace-counting false positives | LOW | `prompt-enrichment-tools.ts` | JSON-like code examples in context can trigger `[JSON truncated]` on valid content. |
| Dead code re-connection | LOW | `collab.ts` | 138-line truncation helper still present. Trivial delete. |

---

## 6. Implementation Status (Re-verified 2026-03-16)

| Priority | Task | Code Evidence | Fixes User Flow Issue? | Status |
|----------|------|---------------|------------------------|--------|
| P0-A | `fetchWithDiscordRetry` exported + used in `postEmbeds` | `client.ts:425` exported; `discord-event-notifier.ts` imports and uses it in `postEmbeds` | YES — lifecycle events now retry on 429 instead of silently failing | ✅ DONE |
| P0-B | `fetchWithDiscordRetry` in `sendMessengerWake` | `client.ts` Discord wake branch uses `fetchWithDiscordRetry` | YES — wake notifications no longer silently drop under rate limiting | ✅ DONE |
| P0-C | Dead code removed from `collab.ts` | Dead report summary helpers removed; orphan `normalizeMessengerTextLine` also deleted | YES — eliminates regression risk and dead branch confusion | ✅ DONE |
| P1-A | Status-colored task embeds | `client.ts` passes status color and task/status fields into wake embeds | YES — task lifecycle notifications are color-coded and structured in Discord | ✅ DONE |
| P1-B | Multi-skill injection | `prompt-enrichment-tools.ts` loops all skills, joins with `---` | YES — agents receive all assigned behavioral directives | ✅ DONE |
| P1-C | Embed overflow trims fields before description | `discord-embed-utils.ts` trims fields bottom-up, description last | YES — preserves task instruction body under Discord limits | ✅ DONE |
| P2-A | LLM intent classification | `direct-chat-handlers.ts` model-backed fallback via `runAgentOneShot` | YES — ambiguous direct chat can route to progress/task/chat more reliably | ✅ DONE |
| P2-B | Dynamic embed parser | `discord-embed-utils.ts` dynamic uppercase-label parser | YES — structured status/report messages now turn into embed fields without fixed label allowlist | ✅ DONE |
| P2-C | Persist `speechThrottleMap` | `discord-event-notifier.ts` + `discord_speech_throttle` schema | YES — meeting speech throttling survives fresh module load / restart | ✅ DONE |

---

## 7. Verification Results (2026-03-16)

**Build:** `npm run build` → ✅ tsc + vite, exit 0, no errors

**Tests:**
- Targeted verification:
  - `server/gateway/client.test.ts`
  - `server/modules/services/discord-embed-utils.test.ts`
  - `server/modules/services/discord-event-notifier.test.ts`
  - `server/modules/workflow/core/prompt-enrichment-tools.test.ts`
  - `server/modules/routes/collab/direct-chat.normalize.test.ts`
  → ✅ **37/37 pass**

**New tests cover:**
- `discord-embed-utils.test.ts` — verifies fields are trimmed before description when over global limit
- `discord-embed-utils.test.ts` — verifies dynamic uppercase labels parse into embed fields
- `discord-event-notifier.test.ts` — verifies meeting speech throttle persists across fresh module import
- `prompt-enrichment-tools.test.ts` — verifies both `FIRST SKILL` and `SECOND SKILL` injected when agent has 2 local skills
- `client.test.ts` — verifies Discord wake retry and structured task status fields

---

## 8. Remaining Pending Work (Next Sprint)

No functional pending items remain from this audit. Only non-blocking follow-up opportunities remain:

| # | Item | File | User Flow Impact | Notes |
|---|------|------|-----------------|-------|
| follow-up | Reduce CSS warning source for `[file:line]` selector | frontend build output | None — build still passes | Cosmetic/minifier cleanup |
| follow-up | Reduce large chunk sizes | Vite bundle split config | None — build still passes | Performance optimization, not correctness |
