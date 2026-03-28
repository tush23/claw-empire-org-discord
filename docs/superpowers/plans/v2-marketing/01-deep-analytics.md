# Phase 1: Deep Analytics & Metric Intelligence

**Objective:** Move from "blind publishing" to a data-driven loop by scraping real-world engagement metrics and visualizing them for the "Controller" (User).

## 1. Metric Scraper Infrastructure (TDD)
- [ ] **Task 1.1:** Implement `MetricScraperService` interface.
- [ ] **Task 1.2:** `XMetricScraper`: Implement v2 API calls to fetch `public_metrics` (retweet_count, reply_count, like_count, quote_count, impression_count).
- [ ] **Task 1.3:** `RedditMetricScraper`: Implement API calls to fetch `score`, `upvote_ratio`, and `num_comments`.
- [ ] **Task 1.4:** Metric Deduplication: Ensure we don't save duplicate snapshots if numbers haven't changed.

## 2. Database & Persistence Layer
- [ ] **Task 1.5:** Create `connector_metrics_history` table:
    ```sql
    CREATE TABLE connector_metrics_history (
      id TEXT PRIMARY KEY,
      draft_id TEXT REFERENCES connector_drafts(id),
      platform_post_id TEXT,
      likes INTEGER,
      shares INTEGER,
      comments INTEGER,
      impressions INTEGER,
      captured_at INTEGER
    );
    ```
- [ ] **Task 1.6:** Update `SheetsWriter` to include an "Analytics Hub" tab that auto-updates when new metrics are scraped.

## 3. UI Dashboard (The "Boss's Screen")
- [ ] **Task 1.7:** Create `AnalyticsSummaryCard.tsx`: Displays real-time aggregate stats (Total Reach, Avg. Engagement).
- [ ] **Task 1.8:** Implement `EngagementChart.tsx`: A time-series chart (Recharts) showing performance growth.
- [ ] **Task 1.9:** Add "Refresh Metrics" button to `ConnectorCard` for manual sync.

## 4. TDD Verification
- **Test:** Mock a 429 Rate Limit from X and verify the scraper handles it via `withRetry`.
- **Test:** Verify that if a post is deleted on the platform, the scraper marks it as `archived` in the DB instead of crashing.
