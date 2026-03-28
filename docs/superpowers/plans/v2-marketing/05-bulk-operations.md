# Phase 5: High-Volume Operations & Bulk Sync

**Objective:** Enable large-scale content synchronization. Move from single posts to managing hundreds of items via automated bulk flows.

## 1. Sheet-to-Draft "Fast Lane" (TDD)
- [ ] **Task 5.1:** Implement `BulkImportService`:
    - Reads a specific "Bulk Upload" tab in Google Sheets.
    - Directly creates rows in `connector_drafts`, bypassing the agent drafting phase.
- [ ] **Task 5.2:** Add "Import from Sheets" button to the Dashboard.
- [ ] **Task 5.3:** Implement column mapping logic (Handle `Platform`, `Content`, `ImageURL`, `ScheduledDate`).

## 2. Advanced Publish Queue
- [ ] **Task 5.4:** Implement `QueueSchedulerService`:
    - Automatically suggests posting times based on "Engagement Peaks" (Phase 1 data).
    - Prevents "Posting Bursts" by ensuring at least 2 hours between posts on the same platform.
- [ ] **Task 5.5:** Create "Calendar Heatmap" UI view.

## 3. Bulk Editor UI
- [ ] **Task 5.6:** Implement "Checkboxes & Batch Actions" in the `DraftApprovalQueue`.
- [ ] **Task 5.7:** "Batch Edit" capability: Update 10 drafts with the same hashtag or scheduled date in one click.

## 4. TDD Verification
- **Test:** Verify that importing a sheet with 100 rows doesn't block the main event loop (Async chunking).
- **Test:** Verify that the scheduler correctly moves a post if another one is already scheduled within the same 2-hour window.
