# Plan: Complete Memory & Discord System Stabilization (Final)

## 1. Discord Reliability & Error Handling
**Goal:** Prevent bot hang and handle rate limits gracefully.

- **Exponential Backoff:** Update `server/messenger/discord-receiver.ts` to implement a `backoffMultiplier`. If an error occurs (especially 429), increase the delay between polls.
- **Attachment Awareness:** Modify `forwardDiscordMessage` to iterate through `message.attachments` and append their Proxy URLs to the message text.
- **Robust Parsing:** Ensure `sendDiscordMessage` in `server/gateway/client.ts` never loses text by using a non-destructive regex extraction logic (already drafted in previous iteration).

## 2. Persistent Interaction State
**Goal:** Prevent loss of "Pick a project" state during server restarts.

- **Schema Update:** Add `pending_agent_actions` table to SQLite.
- **Refactor `direct-chat-handlers.ts`:** Move `pendingProjectBindingByAgent` from a `Map` to the database. This ensures if you are in the middle of a flow on Discord, it persists.

## 3. Intelligent & Deep Memory
**Goal:** Make agent memory more than just a list of past outcomes.

- **Context Enrichment Service:**
    - Create `server/modules/workflow/core/prompt-enrichment-tools.ts`.
    - **Smart Memory Selection:** Use simple keyword-based ranking (or "recency + relevance") to pick the best 10 memories.
    - **Hierarchical Context:** Inject context in this order: `[Character Persona]` -> `[Core Memories]` -> `[Assigned Skills]` -> `[Recent Conversations]` -> `[Current Task/Message]`.
- **Subtask Context Inheritance:** 
    - Update `seedApprovedPlanSubtasks` to store a "context brief" from the parent task into the subtask description or a new field.

## 4. Visual Quality & Unified Branding
**Goal:** No more plain text notifications.

- **Universal Rich Embeds:** 
    - Convert `queueWake` and `notifyTaskStatus` to always use `buildRichEmbed`.
    - Every system event (e.g., "Agent Started", "Meeting Finished") will have a distinct icon and color.
- **Smarter Name Matching:** Implement case-insensitive/fuzzy matching in `session-agent-routing.ts`.

## 5. CEO Agent Intelligence
- Provide `getRecentProjectSummary` to `scheduleAnnouncementReplies`.
- Allow the CEO to say: "Acknowledged! I see this relates to our current work on the Mobile App project."

## Implementation Components Checklist
- [ ] `server/modules/services/memory.ts` (Keyword-based ranking)
- [ ] `server/modules/workflow/core/prompt-enrichment-tools.ts` (New service)
- [ ] `server/messenger/discord-receiver.ts` (Backoff + Attachments)
- [ ] `server/gateway/client.ts` (Rich Embeds for ALL notifications)
- [ ] `server/modules/routes/collab/direct-chat-handlers.ts` (DB persistence for state)
- [ ] `server/modules/bootstrap/schema/base-schema.ts` (New `pending_actions` table)

Shall I proceed with this complete component-by-component implementation?
