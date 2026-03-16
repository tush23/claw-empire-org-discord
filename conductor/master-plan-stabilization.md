# Conductor Master Plan: System Stabilization & Intelligence

## 1. Unified Agent Intelligence (Brain & Memory)
**Goal:** Ensure every AI interaction (Task, Chat, Meeting) is powered by the same enriched context.

- **Component: `PromptEnrichmentService`**
    - Create `server/modules/workflow/core/prompt-enrichment-tools.ts`.
    - **Logic:**
        - **Recency:** Last 20 messages (1000 char limit/msg).
        - **Relevance:** Top 10 memories from `agent_memories` using **keyword-based ranking** (comparing current message/task title to memory content).
        - **Directives:** Inject the agent's Primary Skill template.
    - **Integration Points:**
        - `buildTaskExecutionPrompt`
        - `buildDirectReplyPrompt`
        - `buildMeetingPrompt`
- **Component: `MemoryService` Enhancement**
    - Update `server/modules/services/memory.ts`.
    - Implement `findRelevantMemories(agentId, query, limit)` using a basic term-frequency heuristic.
- **Component: Subtask Continuity**
    - Update `server/modules/workflow/agents/subtask-seeding.ts`.
    - Pass a `parent_context_summary` from the parent task into the subtask description so child agents understand the "Big Picture".

## 2. Robust & Rich Discord Integration
**Goal:** Professional visualization, indestructible polling, and file awareness.

- **Component: `discord-embed-utils` (Unified utility)**
    - Finalize `server/modules/services/discord-embed-utils.ts`.
    - Provide a single source of truth for all Rich Embed layouts.
- **Component: Universal Branding**
    - Update `server/gateway/client.ts`.
    - Convert `queueWake` and `notifyTaskStatus` to use `buildRichEmbed`.
    - All system alerts (Worktree created, meeting conclusion, etc.) now use Embeds.
- **Component: Attachment Support**
    - Update `server/messenger/discord-receiver.ts`.
    - Detect `message.attachments` and append proxy URLs to the forwarded text so agents can "see" images/files.
- **Component: Reliability (Backoff)**
    - Update `server/messenger/discord-receiver.ts`.
    - Implement exponential backoff for 429 (Rate Limit) and 5xx errors to prevent bot "hanging".
- **Component: Resilient Routing**
    - Update `server/messenger/session-agent-routing.ts`.
    - Add case-insensitive and "contains" matching for agent sessions to handle slight naming variations.

## 3. Persistent Interaction State
**Goal:** Zero data loss during server restarts.

- **Component: Database Schema**
    - Update `server/modules/bootstrap/schema/base-schema.ts`.
    - Add `pending_agent_actions` table: `(agent_id, state, payload_json, requested_at)`.
- **Component: Handlers Refactor**
    - Update `server/modules/routes/collab/direct-chat-handlers.ts`.
    - Replace the in-memory `pendingProjectBindingByAgent` Map with database queries.

## 4. CEO Agent Project Awareness
**Goal:** Meaningful announcement replies.

- **Component: Announcement Intelligence**
    - Update `server/modules/routes/collab/announcement-response.ts`.
    - Fetch "Last 3 active projects" and provide them as context to the CEO's automated announcement reply generator.

## Implementation Roadmap
1. **Infrastructure:** Schema update + `discord-embed-utils` + `PromptEnrichmentService`.
2. **Persistence:** Move direct chat state to the database.
3. **Capability:** Discord Attachments + Backoff + Universal Embeds.
4. **Logic:** Integrate Enrichment Service into all 3 prompt types.
5. **CEO IQ:** Update announcement replies with project context.

## Verification Checklist
- [ ] Task: "Agent, what did I tell you in our last direct chat?" (Verifies conversation context).
- [ ] Task: "Summarize this uploaded file" (Verifies attachment handling).
- [ ] Task: "Status of current work" (Verifies CEO Project awareness).
- [ ] Reboot server mid-conversation and verify the agent continues the project selection flow (Verifies persistence).
