# Plan: Fix Discord Embeds and Delegation Issues (Part 2)

## Objective
Address persistent issues with Discord embed formatting, missing text in messages, and ensuring correct notification routing for multi-agent delegations and project context.

## Proposed Changes

### 1. Robust Discord Message Parser (`server/gateway/client.ts`)
- **Single-Pass Extraction:** Redesign `sendDiscordMessage` to identify all delegation keys (`TASK:`, `TO:`, etc.) and their values without modifying the source text during iteration.
- **Improved Field Mapping:** Use a more reliable way to separate the conversational "description" from the "structured fields". Ensure that text is not "lost" if it's not a perfect key match.
- **Dynamic Formatting:** Enhance the "Agent Tagging" logic to be more inclusive of various agent naming patterns.

### 2. Enhanced Mention Detection (`server/modules/routes/collab.ts`)
- **Global Context Search:** Update `detectMentions` to use `matchAll` for finding multiple delegation contexts (e.g., `TO: Agent A and @Department B`) in a single large directive.
- **Smarter Parsing:** Handle separators like `&`, `and`, and `/` when identifying multiple agents in a `TO:` block.

### 3. Project Fallback & Notification Routing (`server/modules/routes/collab/direct-chat-handlers.ts` & `server/modules/services/discord-event-notifier.ts`)
- **Fallback Verification:** Add explicit logging to verify when the automatic project fallback is triggered and ensure it's not being bypassed by overly strict project path validation.
- **Multi-Channel Notifications:** Update `notifyDiscordStep` to allow notifying multiple channels simultaneously if an event involves multiple agents or departments (e.g., a meeting with 3 leaders should ideally notify all 3 corresponding Discord channels).
- **Subtask Transparency:** When a subtask is created, notify the parent task's context channel as well as the subtask assignee's channel.

## Implementation Steps

### Step 1: Fix `sendDiscordMessage` Parser
- Redesign the regex-based extraction loop to collect matches first, then build fields, then clean the description.

### Step 2: Update `detectMentions`
- Use `matchAll` and split `targetText` by common separators to catch all mentioned agents/depts.

### Step 3: Refine Event Routing
- Update `resolveChannels` in `discord-event-notifier.ts` to return multiple channel IDs for relevant events.

## Verification
1. Send a directive mentioning 3 different agents and verify ALL 3 receive a Discord notification.
2. Send a directive with mid-line keys and verify the Embed description remains readable and no text is missing.
3. Verify that a task delegated without a project automatically defaults to the last used project.
