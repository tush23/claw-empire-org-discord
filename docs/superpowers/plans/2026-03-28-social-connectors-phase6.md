# Implementation Plan: Phase 6 — Hyper-Autonomous Orchestration & Chat Control

**Goal:** Enable full natural language control of the social department and implement "Instant Sync" from Sheets.

## 1. Natural Language Triggers (The "Chat" Interface)
- [ ] **Task 46:** Register social media intents in the main chat classifier:
    - `"What's trending on X?"` → Triggers Phase 5 search + Phase 4 report.
    - `"Suggest 3 Reddit posts for legal tech"` → Triggers Strategy Agent.
- [ ] **Task 47:** Implement `ChatConnectorBridge`:
    - Allows the CEO to approve a draft directly in the main chat (e.g., `"Looks good, send it"`).

## 2. Real-Time Memory & Context Injection
- [ ] **Task 48:** Implement `MarketingMemoryService`:
    - Automatically fetches the last 10 successful posts from Sheets before any Marketing task starts.
    - Injects a "History & Voice" block into the agent's system prompt.

## 3. Direct Sheet-to-Draft Bulk Sync (The "Fast Lane")
- [ ] **Task 49:** Create `POST /api/connectors/google-sheets/import-drafts` route.
- [ ] **Task 50:** Build "Import from Sheets" button in UI.
    - Maps columns `Content`, `Platform`, `ScheduledDate` from a "Staging" sheet directly into the `connector_drafts` table.
    - Skips the agent "drafting" phase for pre-written bulk content.

## 4. Lifecycle Hooks & Real-time UI
- [ ] **Task 51:** Implement WebSocket broadcasts for metric updates (`connector_metrics_updated`).
- [ ] **Task 52:** Add "Agent Working" live status indicators to the Connectors dashboard.

## 5. TDD Verification Pattern
- **Red:** Test that a chat message "Send it" does nothing if no draft was recently discussed.
- **Green:** Use `lastDiscussedDraftId` in session state to route the approval.
- **Refactor:** Ensure chat-to-connector communication doesn't expose raw tokens.
