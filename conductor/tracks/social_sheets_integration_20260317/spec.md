# Specification: Social Media and Google Sheets Integrations (2026-03-17)

## Overview
This track introduces connections to major social media platforms (X, Instagram, Reddit, Threads) and Google Sheets. The goal is to empower AI agents with the ability to monitor inbound social activity, post outbound content, and interact bidirectionally with Google Sheets for data management and task execution.

## Functional Requirements

### 1. Authentication & Connection Management
- **Mechanism:** Implement standard OAuth 2.0 flows for all supported platforms (X, Instagram, Reddit, Threads, Google).
- **Storage:** Securely store OAuth tokens, refresh tokens, and connection states within the existing SQLite database.
- **UI Management:** Provide a unified UI within the Claw-Empire dashboard for users to authorize, manage, and revoke access to these external platforms.

### 2. Social Media Capabilities (X, Instagram, Reddit, Threads)
- **Outbound Posting:** Agents must be able to publish text, links, and media (if supported by the platform API) directly to connected accounts.
- **Inbound Monitoring:** Agents must be able to read timelines, mentions, and keyword searches to ingest external context into their planning and execution workflows.

### 3. Google Sheets Integration
- **Bidirectional Data Access:** Agents must be able to connect to specific Google Sheets to perform actions.
- **Read Content:** Agents can retrieve ("get") data from selected sheets or specific cell ranges to inform their tasks.
- **Update Content:** Agents can append, overwrite, or update raw task lists, JSON payloads, and execution logs into designated Google Sheets.

### 4. Agent Tooling
- **Tool Exposure:** Expose these new capabilities as specialized tools (e.g., `post_to_x`, `read_google_sheet`, `update_google_sheet`) within the agent's prompt environment so they can utilize them autonomously during task execution.

## Non-Functional Requirements
- **Security:** Ensure all OAuth tokens are encrypted at rest in the SQLite database.
- **Rate Limiting:** Implement robust error handling and rate-limiting logic to respect the API quotas of the external platforms.

## Acceptance Criteria
- [ ] Users can successfully authenticate and connect X, Instagram, Reddit, Threads, and Google accounts via OAuth 2.0 in the UI.
- [ ] OAuth tokens are securely stored and refreshed in the SQLite database.
- [ ] Agents can successfully execute outbound posts to all 4 social platforms.
- [ ] Agents can successfully read inbound data from all 4 social platforms.
- [ ] Agents can successfully read data from a specified Google Sheet.
- [ ] Agents can successfully update/write data to a specified Google Sheet.
- [ ] All external API calls handle rate limits and errors gracefully.

## Out of Scope
- Formatted, visually styled report generation in Google Sheets (focus is on raw data manipulation).
- Real-time websocket streaming from social platforms (polling or REST API calls are sufficient).