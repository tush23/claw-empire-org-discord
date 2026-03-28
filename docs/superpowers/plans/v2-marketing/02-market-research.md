# Phase 2: Market Intelligence & Research Connectors

**Objective:** Give agents the "Eyes" to see industry trends, SEO opportunities, and competitor activity before they draft content.

## 1. Research Power-Tools (TDD)
- [ ] **Task 2.1:** Implement `MarketResearchConnector` (Bridge to Serper.dev / Google Search API).
- [ ] **Task 2.2:** `tool: search_web`: Allow agents to perform deep research on specific legal topics.
- [ ] **Task 2.3:** `tool: get_trending_keywords`: Agent fetches top SEO terms for "LegalTech" or "Law AI" in real-time.
- [ ] **Task 2.4:** `tool: analyze_competitor_feed`: Agent uses social connectors to read (not just post) competitor timelines.

## 2. SEO Optimization Layer
- [ ] **Task 2.5:** Implement `SEOScoreService`:
    - Analyzes a draft and suggests keyword improvements.
    - Checks for "Trending Hashtags" on X and adds them if relevant.
- [ ] **Task 2.6:** Add "SEO Suggestion" UI component to the `DraftApprovalQueue`.

## 3. The "Strategy" Trigger
- [ ] **Task 2.7:** Add a **"Strategic Deep Dive"** button to the dashboard.
- [ ] **Task 2.8:** This button spawns a high-level "Scout" task:
    - *Goal:* "Find 3 trending legal tech topics from the last 24 hours and create content briefs."

## 4. TDD Verification
- **Test:** Verify `analyze_competitor_feed` correctly filters out non-relevant content (e.g., ads or bot spam) before returning results to the agent.
- **Test:** Ensure `search_web` handles empty results or API timeouts without crashing the agent execution loop.
