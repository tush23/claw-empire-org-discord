# Final Re-Audit Report & Master Implementation Plan
**Date:** March 14, 2026
**Scope:** Memory Service, Prompt Context Flow, and Discord Messenger Integration (Phase 4 Stabilization)

---

## 1. Executive Summary
An exhaustive re-audit of the system's recent enhancements reveals that while the foundation for rich Discord integration and centralized memory is in place, several critical edge cases threaten data integrity, API compliance, and LLM reasoning quality. This document serves as the final, comprehensive plan to resolve these hidden risks before the system is considered fully stable.

---

## 2. Identified Issues & Root Causes

### 2.1 Discord Integration Risks (Data Loss & Hangs)
*   **Embed Field Limit Violation (Critical Data Loss):**
    *   **Root Cause:** Discord imposes a strict `1024` character limit on embed `value` fields and a `256` character limit on `name` fields. Our new `discord-embed-utils.ts` extracts blocks of text following keywords (e.g., `TASK:`) and places them directly into fields.
    *   **Impact:** If an agent outputs a detailed task description or criteria exceeding 1024 characters, the Discord API throws a `400 Bad Request`. Because our current send logic does not handle this gracefully, the entire message is permanently lost.
*   **Missing Send-Side Rate Limiting (429 Errors):**
    *   **Root Cause:** We successfully implemented exponential backoff for the receiver polling. However, `sendDiscordMessage` in `server/gateway/client.ts` uses a raw `fetch` call.
    *   **Impact:** During high activity (e.g., a multi-agent review meeting), Discord may rate-limit the bot. The fetch will fail, throwing an error, and the agent's message will not be delivered.
*   **Total Embed Size Limit:**
    *   **Root Cause:** Discord limits the *total* character count of all text in an embed (title, description, fields, footer) to `6000` characters.
    *   **Impact:** If an agent sends 4000 characters of text plus a 2500-character `[reasoning]` block, the request will fail, leading to data loss.

### 2.2 Memory & Context Degradation
*   **Destructive Context Truncation (LLM Confusion):**
    *   **Root Cause:** `PromptEnrichmentService` uses `slice(0, 600)` to enforce memory limits.
    *   **Impact:** Hard slicing can sever JSON objects or Markdown code blocks (e.g., leaving an unclosed ` ``` `). This bleeds into the rest of the system prompt, causing severe instruction following degradation in the LLM.
*   **Skill Injection Regression:**
    *   **Root Cause:** During the refactor to centralize context in `prompt-enrichment-tools.ts`, the logic that reads an agent's assigned skill template from the file system was accidentally omitted.
    *   **Impact:** Agents are executing tasks without their specialized behavioral guidelines.
*   **Unutilized Dark Data (`agent_learning_patterns`):**
    *   **Root Cause:** The database contains an `agent_learning_patterns` table for persistent, evolving best practices, but it is never queried.
    *   **Impact:** Agents cannot benefit from historical learning or self-correction patterns.

---

## 3. Final Master Plan for Fixes

### Phase 1: Robust Discord Utility Updates
**Target Files:** `server/modules/services/discord-embed-utils.ts`, `server/gateway/client.ts`

1.  **Enforce Safe Embed Limits:**
    *   Update `parseMessageForEmbed` to strictly limit field values to `1024` characters.
    *   If a parsed field exceeds 1024 characters, truncate it safely with `...[continued below]` and spill the remaining text back into the main `description` body so no data is lost.
    *   Enforce a global `6000` character limit check before generating the final JSON payload.
2.  **Implement Send-Side Backoff:**
    *   Wrap the `fetch` call inside `sendDiscordMessage` with a retry loop.
    *   If a `429 Too Many Requests` is received, parse the `retry_after` header, delay execution, and retry the send.

### Phase 2: Context & Memory Hardening
**Target Files:** `server/modules/workflow/core/prompt-enrichment-tools.ts`, `server/modules/services/memory.ts`

1.  **Implement `safeTruncate`:**
    *   Write a utility function that checks for unmatched Markdown backticks or JSON braces.
    *   If a hard limit cuts inside a code block, the utility will automatically append closing backticks (```) to prevent prompt bleeding.
2.  **Restore Skill Injection:**
    *   Query the `agent_skills` table within `getEnrichedContext`.
    *   Load the associated local Markdown files and append them to the context block as `[Assigned Skill Directives]`.
3.  **Activate Learning Patterns:**
    *   Add a query in the Enrichment Service to fetch the top 3-5 `agent_learning_patterns` for the active agent, sorted by `frequency` and `last_observed_at`.
    *   Inject these into the prompt as `[Learned Best Practices]`.

---

## 4. Verification & Sign-off Checklist
- [ ] Send a mock Discord message with a single field exceeding 1500 characters -> Verify it splits correctly between the field and description.
- [ ] Simulate a 429 response during `sendDiscordMessage` -> Verify the system waits and retries successfully.
- [ ] Inject a memory containing a 1000-character JSON string -> Verify `safeTruncate` cuts it cleanly without breaking the prompt structure.
- [ ] Verify that agent CLI processes output logs confirming that their local `.md` skill templates are loaded.
