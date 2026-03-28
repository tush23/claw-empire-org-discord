# Phase 8: LinkedIn Connector (Professional Reach)

**Objective:** Expand into professional networking to build B2B authority. Focus on the LinkedIn UGC (User Generated Content) Post API.

## 1. Professional Auth & Posting (TDD)
- [ ] **Task 8.1:** Implement LinkedIn OAuth 2.0 with `w_member_social`, `r_liteprofile`, and `r_ads_reporting` scopes.
- [ ] **Task 8.2:** Implement `LinkedInPublisher`: Support text-based and link-sharing posts.
- [ ] **Task 8.3:** Multi-Type Support: Distinguish between "Personal" and "Organization" (Page) posting.

## 2. Professional Intelligence
- [ ] **Task 8.4:** `LinkedInMetricScraper`: Fetch `totalShareStatistics` (Unique Impressions, Clicks, Likes, Comments).
- [ ] **Task 8.5:** `LinkedInListener`: Monitor comments on your posts for high-value professional leads.
- [ ] **Task 8.6:** Lead Scoring: Automatically "Up-score" leads coming from LinkedIn in the `GrowthService`.

## 3. UI & Integration
- [ ] **Task 8.7:** Add "LinkedIn Article Preview" to the dashboard.
- [ ] **Task 8.8:** Chat Control: Enable `"What is our professional reach on LinkedIn?"` command.

## 4. TDD Verification Pattern
- **Red:** Test that `getMetrics` returns an error for posts older than the API retention limit.
- **Green:** Implement the `UGC Post` share API call.
- **Refactor:** Sanitize LinkedIn's heavy nested JSON response to fit the `MetricSnapshot` interface.
