# Phase 6: Growth Engine & Community Management

**Objective:** Transform the social media presence into a "Community." Automate engagement, track sentiment, and convert social hits into leads.

## 1. Autonomous Engagement (TDD)
- [ ] **Task 6.1:** Implement `AutoReplyService`:
    - Monitors DMs and common mentions.
    - If sentiment is positive and intent is simple (e.g., "Thanks!", "How to join?"), agent drafts an auto-reply.
- [ ] **Task 6.2:** `tool: like_mention`: Automatically likes positive mentions of the brand.

## 2. Sentiment & Brand Monitoring
- [ ] **Task 6.3:** Implement `SentimentAnalysisService`:
    - Scores every inbound social event (Positive, Neutral, Negative).
    - Triggers an "Alert Task" for the CEO if a high-reach negative mention is detected.
- [ ] **Task 6.4:** Add "Brand Health" score to the Analytics dashboard.

## 3. Lead Generation Bridge
- [ ] **Task 6.5:** Implement `SocialToLeadBridge`:
    - Automatically captures social handles of highly engaged users.
    - Writes them to a "Leads & Outreach" sheet tab.
- [ ] **Task 6.6:** `tool: score_lead`: Agents analyze a user's social bio to determine if they are a potential customer.

## 4. TDD Verification
- **Test:** Verify that `AutoReply` never sends a message without at least a 10-second "Think time" (to feel human).
- **Test:** Verify that "Negative" sentiment alerts are prioritized in the task inbox.
- **Test:** Ensure lead capturing respects privacy by only storing public handles and non-PII data.
