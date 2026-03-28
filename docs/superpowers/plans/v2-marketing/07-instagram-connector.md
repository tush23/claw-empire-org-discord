# Phase 7: Instagram Connector (Visual Reach)

**Objective:** Integrate Instagram into the ecosystem to handle visual storytelling. This includes media management and community engagement via the Meta Graph API.

## 1. Authentication & Media Foundation (TDD)
- [ ] **Task 7.1:** Implement Instagram OAuth flow (Meta Login) with `instagram_basic`, `instagram_content_publish`, and `instagram_manage_messages` scopes.
- [ ] **Task 7.2:** Implement `MediaStorageService` stub: A way to provide public URLs for agent-generated images (required for IG API).
- [ ] **Task 7.3:** `InstagramPublisher`: Support single-image and carousel posts via the Container API.

## 2. Metrics & Listening (Phase 1 & 6 Integration)
- [ ] **Task 7.4:** `InstagramMetricScraper`: Fetch `impressions`, `reach`, `saved`, and `engagement` for every post.
- [ ] **Task 7.5:** `InstagramListener`: Poll for DMs and Story Mentions.
- [ ] **Task 7.6:** Sentiment Integration: Pass IG comments through the `GrowthService` for lead generation.

## 3. UI Dashboard Updates
- [ ] **Task 7.7:** Add "Instagram Media Preview" to the `DraftApprovalQueue`.
- [ ] **Task 7.8:** Implement "Instagram Insights" card in the Analytics dashboard.

## 4. TDD Verification Pattern
- **Red:** Test that `publish` fails if no image URL is provided (IG requirement).
- **Green:** Implement the 3-step IG handshake (Create Container -> Check Status -> Publish).
- **Refactor:** Ensure media status polling doesn't block the server event loop.
