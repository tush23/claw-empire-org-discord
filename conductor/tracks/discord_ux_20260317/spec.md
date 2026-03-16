# Specification: Discord UX Optimization (2026-03-17)

## Overview
This track optimizes the Discord user experience for AI agent interactions, focusing on threading, message burst handling, visual feedback, and multi-user context management.

## Functional Requirements

### 1. Intelligent Threading
- **Trigger:** @mentions of the agent or specific support keywords (e.g., "help", "support", "question").
- **Action:** Create a Public Thread in the active channel.
- **Naming:** Thread title must be a summary of the user's initial query (max 90 chars).
- **Initial Reply:** The agent's first response must be inside the thread, using the Discord **Reply feature** to link back to the original message.

### 2. Burst Message Handling (Debounce)
- **Logic:** Implement a **3-5 second "Sliding Window" debounce**. The timer resets with each new message from the same user within the window.
- **Concatenation:** Once the window closes, all messages from that user are concatenated into a single prompt for the LLM.
- **History Management:** Within the thread, the agent should fetch and maintain a context window of the **last 10-15 messages**.

### 3. Reaction-Based Visual Feedback
- **Agent Status Reactions:**
  - 👀 (Eyes): Processing/generating a response.
  - 📖 (Book): Reading context or searching history.
  - ❓ (Question mark): Confused or requires clarification.
  - ✅ (Checkmark): Task successfully completed.
  - ❌ (Cross): Error occurred (accompanied by a user-friendly error message).
- **Interactive User Reactions (Action Triggers):**
  - 🔄 (Repeat): User clicks to "Regenerate" the last response.
  - 🗑️ (Trash): User clicks to have the agent delete its own last response.

### 4. Edge Case & Resource Management
- **Multi-User Context:** Acknowledge new users entering an existing thread, but prioritize original thread context unless a topic shift is explicitly requested.
- **Auto-Archive:** Rely on native Discord channel settings for auto-archiving inactive threads.
- **Rate Limiting:** Implement a **"Cool Down Window"** to ignore a user for X seconds after a burst if they continue to spam queries.

## Acceptance Criteria
- [ ] Agent creates a thread on @mention or keywords.
- [ ] Multiple messages sent within 5 seconds are concatenated correctly.
- [ ] Reactions (👀, 📖, ❓, ✅, ❌) are applied at the correct stages.
- [ ] User 🔄 triggers regeneration and 🗑️ triggers message deletion.
- [ ] Multi-user acknowledgement logic is verified in threads.
- [ ] Rate limiting (cool down) is enforced successfully.

## Out of Scope
- Support for other messenger platforms (Slack, Telegram, etc.) in this track.
- Private threads or direct messages.
