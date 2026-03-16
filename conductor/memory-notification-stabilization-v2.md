# Plan: Memory & Notification System Stabilization

## 1. Context & Memory Homogenization
**Goal:** Ensure agents have the same "brain" (memories, context, skills) regardless of where they are interacting (Task, Direct Chat, or Meeting).

- **Centralize Prompt Enrichment:**
    - Create `server/modules/workflow/core/prompt-enrichment-tools.ts`.
    - Implement a utility that fetches:
        - **Core Memories:** Top 10-15 relevant memories from `agent_memories` table (including `context_json`).
        - **Recent Conversations:** Last 20 messages with a 1000-character limit per message.
        - **Skill Templates:** Injected primary skill logic.
- **Integration:**
    - Update `buildTaskExecutionPrompt` (in `execution-start-task.ts`).
    - Update `buildDirectReplyPrompt` (in `meeting-prompt-tools.ts`).
    - Update `buildMeetingPrompt` (in `meeting-prompt-tools.ts`).

## 2. Advanced Discord Capabilities
**Goal:** Improve formatting, handle attachments, and unify visual style.

- **File Attachments:**
    - Update `server/messenger/discord-receiver.ts` (`forwardDiscordMessage`) to detect `message.attachments`.
    - If attachments exist, append their URLs to the message text so agents can "see" them.
- **Universal Embeds for System Status:**
    - Update `server/gateway/client.ts` (`queueWake` and `notifyTaskStatus`).
    - Ensure that even automated status updates (like "Task Created" or "Worktree Created") are wrapped in a `buildRichEmbed` when sending to Discord.
- **Smarter Name Matching:**
    - Update `server/messenger/session-agent-routing.ts` to include a case-insensitive fallback or fuzzy match for `sessionName` to make agent routing from Discord more resilient.

## 3. CEO Agent Announcement Intelligence
**Goal:** Replace hardcoded heuristics with real project awareness.

- Update `server/modules/routes/collab/announcement-response.ts`.
- When generating an announcement reply, provide the agent with a brief summary of the **current active projects** and **recent high-priority tasks** so the "Acknowledged" message can be more specific (e.g., "Acknowledged! This aligns with our current work on Project X.").

## Implementation Phases

### Phase 1: Foundation & Utility
- Implement `PromptEnrichmentService`.
- Implement `Attachment Handling` in Discord receiver.

### Phase 2: System-wide Integration
- Integrate enrichment into all 3 prompt types.
- Unify `queueWake` status updates with rich Embeds.

### Phase 3: RESILIENCE & IQ
- Implement fuzzy routing for Discord.
- Inject project context into Announcement replies.

## Verification
1. Upload a file to Discord and ask the agent "What is in this file?".
2. Send a direct chat to an agent and verify it mentions its "Core Memories" if relevant.
3. Check the "announcements" channel and verify the CEO agent's reply mentions a specific project or task context.
