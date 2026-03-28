# Implementation Plan: Phase 5 — Market Intelligence, SEO & Trend Research

**Goal:** Empower agents to look "outside" the company by adding web search and SEO research capabilities to the connector ecosystem.

## 1. Research Connectors (TDD)
- [ ] **Task 39:** Implement `SearchConnector` using Serper.dev or Google Search API.
- [ ] **Task 40:** Create `get_trending_keywords` agent tool (SCOUT superpower).
- [ ] **Task 41:** Create `analyze_competitor_activity` tool (uses social search + web search).

## 2. Strategic Strategy Engine
- [ ] **Task 42:** Implement `MarketingStrategist` agent role definition.
- [ ] **Task 43:** Add "Analyze & Generate" button to the Dashboard.
- [ ] **Task 44:** Create `POST /api/connectors/strategy/generate` route.
    - Triggers an agent to read internal Analytics (Phase 4) + external Trends (Phase 5).
    - Submits 5 high-potential drafts to the queue.

## 3. SEO Optimization Layer
- [ ] **Task 45:** Implement `optimize_for_seo` tool:
    - Automatically adjusts draft text to include high-volume keywords.
    - Suggests optimal posting times based on historical engagement peaks.

## 4. TDD Verification Pattern
- **Red:** Test that `search_platform` returns an error if no API key is provided.
- **Green:** Mask keys and fetch real results from Serper.
- **Refactor:** Sanitize search results to reduce token context waste.
