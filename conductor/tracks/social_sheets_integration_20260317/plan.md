# Implementation Plan: Social Media and Google Sheets Integrations (2026-03-17)

## Phase 1: OAuth Foundation & Storage [checkpoint: 15712e6]
Establish the core authentication infrastructure to securely handle external connections.

- [x] Task: Research and define OAuth 2.0 scopes and endpoints for X, Instagram, Reddit, Threads, and Google. ef1949c
- [x] Task: Write Tests for OAuth token encryption, storage, and retrieval logic in the database (Red Phase) 8d72fde
- [x] Task: Implement SQLite schema updates and token management logic (Green Phase) 5d59a82
- [x] Task: Write Tests for UI connection management (connect/disconnect flows) (Red Phase) e432250
- [x] Task: Implement connection management UI components in the dashboard (Green Phase) df525f6
- [x] Task: Conductor - User Manual Verification 'Phase 1: OAuth Foundation & Storage' (Protocol in workflow.md) 15712e6

## Phase 2: Social Media API Integration [checkpoint: 5ad522b]
Implement the core API clients for the social platforms.

- [x] Task: Write Tests for X (Twitter) API client (post and read endpoints) (Red Phase) b93829e
- [x] Task: Implement X API client with rate limit handling (Green Phase) 578a517
- [x] Task: Write Tests for Instagram API client (post and read endpoints) (Red Phase) 9dca7c7
- [x] Task: Implement Instagram API client with rate limit handling (Green Phase) 92f7fe8
- [x] Task: Write Tests for Reddit API client (post and read endpoints) (Red Phase) f1fd717
- [x] Task: Implement Reddit API client with rate limit handling (Green Phase) 5329ed4
- [x] Task: Write Tests for Threads API client (post and read endpoints) (Red Phase) d0c1999
- [x] Task: Implement Threads API client with rate limit handling (Green Phase) 5c3d889
- [x] Task: Conductor - User Manual Verification 'Phase 2: Social Media API Integration' (Protocol in workflow.md) 5ad522b

## Phase 3: Google Sheets API Integration [checkpoint: 389663d]
Implement the bidirectional data access for Google Sheets.

- [x] Task: Write Tests for Google Sheets API client (read cell/range data) (Red Phase) adf1ff9
- [x] Task: Implement Google Sheets read functionality (Green Phase) c18f912
- [x] Task: Write Tests for Google Sheets API client (update/append data) (Red Phase) 81ddccc
- [x] Task: Implement Google Sheets write functionality (Green Phase) cfa2216
- [x] Task: Conductor - User Manual Verification 'Phase 3: Google Sheets API Integration' (Protocol in workflow.md) 389663d

## Phase 4: Agent Tool Exposure [checkpoint: 151c3f1]
Wire the new API clients into the agent execution environment as actionable tools.

- [x] Task: Write Tests for social media agent tools (`post_to_social`, `read_social_feed`) (Red Phase) ae12607
- [x] Task: Implement and register social media tools in the agent runtime (Green Phase) 2d7a779
- [x] Task: Write Tests for Google Sheets agent tools (`read_google_sheet`, `update_google_sheet`) (Red Phase) 570ef75
- [x] Task: Implement and register Google Sheets tools in the agent runtime (Green Phase) 75c2b98
- [x] Task: Conductor - User Manual Verification 'Phase 4: Agent Tool Exposure' (Protocol in workflow.md) 151c3f1

## Phase: Review Fixes
- [x] Task: Apply review suggestions f02daa6
- [x] Task: Fix missing OAUTH_ENCRYPTION_SECRET export in helpers.ts 7610973
- [x] Task: Implement missing OAuth handleCallback functions and route wiring 9529dff
- [x] Task: Add social media OAuth environment variable placeholders to .env.example 3511869
- [x] Task: Create step-by-step OAuth setup guide documentation 5fc0969
- [x] Task: Fix deps.sendMessengerReaction runtime crash and add session support 31a454b