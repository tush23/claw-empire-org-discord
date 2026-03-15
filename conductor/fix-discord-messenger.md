# Plan: Fix Discord Messenger Integration (Updated)

## Identified Issues & Root Causes

1. **Replay Loop ("asked project again then continue reply of old part")**
   - **Root Cause:** In `server/messenger/discord-receiver.ts`, if an error occurs during message processing, the read cursor is not updated, causing the same messages to be processed repeatedly.
   - **Fix:** Move error handling inside the loop and update the cursor immediately after each successful message.

2. **Persistent Project Prompts**
   - **Root Cause:** If a task is delegated but no project is explicitly found, the system always asks the user.
   - **Fix:** Implement a fallback to the **most recently used project** automatically if one exists, instead of asking immediately.

3. **Data Loss & Formatting (Missing Text, Embed Issues)**
   - **Root Cause:** Discord has a character limit (2000 for content, 4096 for embeds). Current parsing is newline-based and fails to detect mid-line delegation keys.
   - **Fix:** Use rich **Embeds** for all responses. Implement advanced parsing that detects delegation keys (`TASK:`, `PRIORITY:`, etc.) mid-line and maps them to Embed fields. Use dynamic coloring (Red for P0, Orange for P1) and bold mentions for agents.

## Implementation Steps

### Step 1: Fix Polling Cursor Idempotency
- File: `server/messenger/discord-receiver.ts`
- Move `try/catch` inside the message loop.
- Update `routeMaxMessageId` and `persistedCursors` per-message.

### Step 2: Implement Project Fallback
- File: `server/modules/routes/collab/direct-chat-handlers.ts`
- In `scheduleAgentReply`, if no project is resolved, try to load the most recent project from the DB.
- Use it as the default if found, otherwise proceed with the "ask user" flow.

### Step 3: Advanced Discord Formatting & Embedding
- File: `server/gateway/client.ts` (`sendDiscordMessage`)
- Rewrite the parser to detect keys (`TASK DELEGATION`, `TO:`, `PRIORITY:`, etc.) globally using robust regex.
- Separate "Thinking" process into its own muted Embed.
- Populate Embed `fields` with structured data.
- Apply priority colors and bold tags for agent names.

### Step 4: Smarter Mention Detection
- File: `server/modules/routes/collab.ts`
- Update `detectMentions` to look for agent and department names without the `@` prefix when they appear in a delegation context (e.g., after "TO:").

## Verification
1. Send a one-line delegation message and verify it becomes a structured Embed.
2. Verify P0 tasks trigger a Red Embed.
3. Verify the system uses the last project instead of asking "Existing or New?".
4. Verify long messages split correctly across Embeds (or chunks).
