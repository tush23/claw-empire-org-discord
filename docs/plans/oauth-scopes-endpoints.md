# OAuth 2.0 Scopes and Endpoints Reference (2026-03-18)

This document outlines the OAuth 2.0 configuration required for the social media and Google Sheets integrations.

## 1. X (Twitter) API v2
- **Authorization Endpoint:** `https://twitter.com/i/oauth2/authorize`
- **Token Endpoint:** `https://api.twitter.com/2/oauth2/token`
- **Required Scopes:**
  - `tweet.read`: View posts and timeline.
  - `tweet.write`: Create and delete posts.
  - `users.read`: View profile information.
  - `offline.access`: Required for refresh tokens.
- **Notes:** Uses PKCE.

## 2. Instagram API (Graph)
- **Authorization Endpoint:** `https://www.facebook.com/v22.0/dialog/oauth`
- **Token Endpoint:** `https://graph.facebook.com/v22.0/oauth/access_token`
- **Required Scopes:**
  - `instagram_basic`: Read profile and media.
  - `instagram_content_publish`: Post photos/videos (Professional accounts).
  - `instagram_manage_comments`: Read/reply to comments.

## 3. Reddit API
- **Authorization Endpoint:** `https://www.reddit.com/api/v1/authorize`
- **Token Endpoint:** `https://www.reddit.com/api/v1/access_token`
- **Base API URL:** `https://oauth.reddit.com`
- **Required Scopes:**
  - `identity`: Access username/karma.
  - `read`: Read posts/comments.
  - `submit`: Create posts/comments.
- **Notes:** Requires custom `User-Agent`.

## 4. Threads API
- **Authorization Endpoint:** `https://threads.net/oauth/authorize`
- **Token Endpoint:** `https://graph.threads.net/access_token`
- **Required Scopes:**
  - `threads_basic`: Core access.
  - `threads_content_publish`: Create/publish posts.
  - `threads_manage_replies`: Manage replies.

## 5. Google Sheets API v4
- **Authorization Endpoint:** `https://accounts.google.com/o/oauth2/v2/auth`
- **Token Endpoint:** `https://oauth2.googleapis.com/token`
- **Required Scopes:**
  - `https://www.googleapis.com/auth/spreadsheets`: Full read/write access to sheets.
  - `https://www.googleapis.com/auth/drive.file`: Access to files created/opened by the app.
