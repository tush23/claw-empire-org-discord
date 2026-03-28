# Phase 4: Natural Language Control & Chat Integration

**Objective:** Enable the CEO to control the entire marketing operation through the main Chat UI. Move from buttons to conversation.

## 1. Social Intent Recognition (TDD)
- [ ] **Task 4.1:** Register `SOCIAL_MARKETING` intent category in the chat classifier.
- [ ] **Task 4.2:** Implement intent mapping for:
    - `"Generate 3 posts about legal AI"` -> Spawns Scout + Creator.
    - `"What's the status of my Reddit draft?"` -> Returns status from `connector_drafts`.
    - `"Approve all pending X posts"` -> Bulk approves via `ApprovalFlow`.

## 2. The "Chat-to-Connector" Bridge
- [ ] **Task 4.3:** Implement `ChatActionBridge`:
    - Allows the chat runner to call `connectorRegistry.get(platform).publish()`.
    - Securely checks for draft existence before action.
- [ ] **Task 4.4:** Real-time feedback: Use WebSockets to post a "Live Link" in chat as soon as a post goes live.

## 3. Collaborative Drafting
- [ ] **Task 4.5:** Implement `tool: get_draft_review`: Agent posts draft content to chat and waits for user feedback before saving to the DB.
- [ ] **Task 4.6:** "Refine via Chat": User says "Make it more professional," and the agent updates the draft row in the DB immediately.

## 4. TDD Verification
- **Test:** Verify that "Approve draft 123" only works if draft 123 is currently in `pending_approval` status.
- **Test:** Verify that the agent can handle multi-step chat commands (e.g., "Research trends, then draft a tweet, then wait for my approval").
