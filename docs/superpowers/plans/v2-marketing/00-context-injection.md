# Phase 0: The "Anti-Amnesia" Context Injection

**Objective:** Automatically "whisper" recent posting history into the agent's ear so they maintain brand consistency and avoid repetition without manual effort.

## 1. Automated Retrieval Logic (TDD)
- [ ] **Task 0.1:** Implement `RecentHistoryService`:
    - Fetches the last 5 rows from "X Posts" and "Reddit Posts" sheet tabs.
    - Also fetches any `published` drafts from the local `connector_drafts` table.
- [ ] **Task 0.2:** Create `ContextSlicer`:
    - Formats the retrieved rows into a compact "Memory Block" (e.g., "Yesterday: [X] 'Hello World'").
    - Ensures the block stays under 500 tokens to save context space.

## 2. Workflow Integration
- [ ] **Task 0.3:** Update `server/modules/workflow/orchestration/execution-start-task.ts`:
    - Before spawning the agent, call `RecentHistoryService`.
    - Inject the "Memory Block" into the system prompt under a header `## RECENT SOCIAL MEDIA CONTEXT`.
- [ ] **Task 0.4:** Dynamic Instruction: Add a system rule: "Review the RECENT CONTEXT before drafting to ensure variety in topics and tone."

## 3. TDD Verification
- **Test:** Mock a scenario with 3 existing posts in the DB and verify the agent's system prompt contains those 3 posts.
- **Test:** Verify that if the Google Sheet is unreachable, the agent still receives local DB history as a fallback.
