# Phase 3: Content Memory & Narrative Consistency

**Objective:** Ensure the system has "Memory." Agents should remember past successes and failures to maintain a consistent "Brand Voice."

## 1. Automated Context Injection (TDD)
- [ ] **Task 3.1:** Implement `ContextInjectionService`:
    - Automatically queries the last 10 published posts from the DB/Sheets when a Marketing agent starts.
    - Queries the most recent "Analytics" snapshot (Phase 1).
- [ ] **Task 3.2:** `MarketingMemoryBlock`: A dynamic prompt section injected into every agent session:
    > "Recent History: [Post A - 50 Likes], [Post B - 2 Likes]. Focus more on the tone of Post A."

## 2. Brand Voice Engine
- [ ] **Task 3.3:** Implement `BrandVoiceTool`:
    - Analyzes existing posts to extract "Keywords," "Tone," and "Common Phrases."
    - Warns agents if their new draft is "Off-Brand."
- [ ] **Task 3.4:** Add "Voice Meter" UI indicator to the draft editor.

## 3. Feedback Loop (Learning from Rejections)
- [ ] **Task 3.5:** Update `ApprovalFlow.reject()` to save the `rejection_reason`.
- [ ] **Task 3.6:** Ensure the next time an agent drafts for the same task, it sees the rejection reason from the previous attempt.

## 4. TDD Verification
- **Test:** Verify that if a draft is rejected for "Too formal," the next draft produced by the agent has a "Formal-to-Casual" score shift.
- **Test:** Verify that context injection doesn't exceed the token limit (Surgical slicing of history).
