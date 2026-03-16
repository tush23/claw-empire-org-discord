# Plan: Fix Discord Status Report Routing and 401 Unauthorized Errors

## Identified Issues & Root Causes

### 1. 401 Unauthorized Errors in Discord Event Notifier
*   **Symptom:** `[discord-event-notifier] failed to post meeting_kickoff: discord embed failed (401): {"message": "401: Unauthorized", "code": 0}`
*   **Root Cause:** The `loadDiscordConfig` function in `server/modules/services/discord-event-notifier.ts` was reading the Discord bot token from the database but **failing to decrypt it** before returning it to the `postEmbeds` function. The Discord API rejected the encrypted token with a 401 error.
*   **Fix:** Import `decryptMessengerTokenForRuntime` and use it to decrypt the global token and any session-specific tokens before generating the `ChannelRoutes`.

### 2. "Status Report" Triggering Meetings Instead of Progress Updates
*   **Symptom:** When a user asked the CEO Agent "current status report", the agent would treat it as a new task creation request, fall back to the most recent project (because no project was specified), and initiate a planning meeting.
*   **Root Cause:** In `server/modules/routes/collab/direct-chat-handlers.ts`, the logic evaluated `shouldTreatDirectChatAsTask(ceoMessage, messageType)` *before* checking `isProjectProgressInquiry(ceoMessage, messageType)`. Because "report" is a keyword that triggers `shouldTreatDirectChatAsTask`, the system routed the message into the Task Execution flow, completely bypassing the intended Progress Summary flow.
*   **Fix:** Reorder the logic in `scheduleAgentReply` so that `isProjectProgressInquiry` is checked and executed *before* deciding if the message should be treated as a new task. This ensures status inquiries are correctly routed to `sendProjectProgressReply`.

## Implementation Steps (Already Verified in Memory)

1.  **Update `discord-event-notifier.ts`:**
    *   Import `decryptMessengerTokenForRuntime`.
    *   Update `loadDiscordConfig` to decrypt the global channel token and session tokens.
    *   Ensure the decrypted tokens are correctly mapped and passed to the `postEmbeds` function.
2.  **Update `direct-chat-handlers.ts`:**
    *   Move the `if (isProjectProgressInquiry(...))` block to the top of `scheduleAgentReply`, right after basic validation.
    *   Remove the redundant `isProjectProgressInquiry` check from the bottom of the function.

## Verification
-   The Discord Event Notifier will now successfully post rich embeds to channels without 401 errors.
-   When a user asks for a "status report", the CEO Agent will immediately trigger the progress summary workflow, bypassing task creation and avoiding unnecessary meetings.