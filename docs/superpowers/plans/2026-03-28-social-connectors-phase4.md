# Implementation Plan: Phase 4 — Engagement Analytics & Data Hub

**Goal:** Transform the system from "Publishing-only" to "Data-Informed" by scraping metrics (Likes, Shares, Comments) and visualizing them in the UI.

## 1. Core Logic & Metric Scrapers (TDD)
- [ ] **Task 29:** Implement `IConnector.getMetrics(postId: string)` interface.
- [ ] **Task 30:** Update `XConnector` to fetch tweet metrics (public v2 metrics).
- [ ] **Task 31:** Update `RedditConnector` to fetch post metrics (upvotes, comment counts).
- [ ] **Task 32:** Implement `AnalyticsAggregator` service to poll metrics for all `published` drafts every 6 hours.

## 2. Data Persistence (Sheets & DB)
- [ ] **Task 33:** Create "Analytics Hub" tab logic in `SheetsWriter`.
- [ ] **Task 34:** Implement metric history tracking in a new DB table `connector_metric_snapshots`.
- [ ] **Task 35:** Add `GET /api/connectors/analytics` endpoint to serve time-series data to the frontend.

## 3. Frontend Visualization
- [ ] **Task 36:** Create `src/components/AnalyticsDashboard.tsx`.
- [ ] **Task 37:** Implement "Performance Cards" (Best performing post, Total Reach, Engagement Rate).
- [ ] **Task 38:** Build engagement charts (Recharts/Chart.js) showing growth across X and Reddit.

## 4. TDD Verification Pattern
- **Red:** Test that `XConnector.getMetrics` returns 404 for non-existent IDs.
- **Green:** Implement the fetch call with proper token usage.
- **Refactor:** Ensure the metrics call uses the `withRetry` utility.
