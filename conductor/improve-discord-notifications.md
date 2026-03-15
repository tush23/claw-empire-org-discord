# Plan: Advanced Discord Formatting and Missing Notifications

## Objective
Further improve Discord message structure with advanced parsing for delegation blocks, and ensure task-related events (creation, assignment) are correctly notified to the respective Discord channels.

## Proposed Changes

### 1. Advanced Discord Message Parsing (`server/gateway/client.ts`)
Upgrade `sendDiscordMessage` to recognize complex delegation and task blocks.
- **Enhanced Regex:** Detect keys like `TASK DELEGATION`, `FROM:`, `TO:`, `PRIORITY:`, `DEADLINE:`, `OBJECTIVE:`, `TASK:`, `CRITERIA:`, `REQUIREMENTS:`.
- **Structured Fields:** Map these keys to distinct Embed fields instead of just putting them in the description.
- **Visual Hierarchy:** Use the description for the conversational part of the message and fields for the technical/structured part.
- **Color Coding:** Use specific colors for high-priority tasks (e.g., P0/P1) if detected in the text.

### 2. Task Assignment Notifications (`server/modules/routes/core/tasks/crud.ts`)
Ensure that whenever a task is created or its assignment changes via the API, Discord is notified.
- **POST /api/tasks:** Call `notifyDiscordStep` with `{ type: "agent_spawned", ... }` if an agent is assigned during creation.
- **PATCH /api/tasks/:id:** Call `notifyDiscordStep` if the `assigned_agent_id` is updated.

### 3. Broaden Event Routing (`server/modules/services/discord-event-notifier.ts`)
Improve how notifications find their way to channels.
- **Heuristic Routing:** If a subtask is created and we don't have a specific channel for the assigned agent, try routing to an "announcements", "tasks", or "general" channel if configured in the sessions.
- **Mention Support:** While real Discord `<@ID>` mentions require user mapping, we can format agent names as `**@AgentName**` to make them stand out.

## Implementation Steps

### Step 1: Update `server/gateway/client.ts`
- Rewrite the parsing logic in `sendDiscordMessage` to handle the new keys and structure.
- Improve the Embed payload construction.

### Step 2: Update `server/modules/routes/core/tasks/crud.ts`
- Add imports for `notifyDiscordStep`.
- Inject notification calls in the create and update handlers.

### Step 3: Update `server/modules/services/discord-event-notifier.ts`
- Refine `resolveChannels` to be more robust.
- Update `buildEmbed` for `subtask_created` to be more descriptive.

## Verification
1. Send a complex delegation message (like the user's example) and verify it appears as a structured Embed with fields.
2. Create a new task with an assignee via the UI and verify a "🚀 Agent Spawned" notification appears in the agent's Discord channel.
3. Reassign a task and verify the notification is triggered.
