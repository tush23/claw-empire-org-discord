# Setup Guide: Autonomous Marketing Ecosystem

To fully activate the marketing department, you need to provide the following API credentials and set up your external accounts.

---

## 1. Core Environment Variables (.env)
Add these to your `.env` file. The **Encryption Secret** is mandatory for security.

```bash
# MANDATORY: 32-character random string to encrypt your social tokens
OAUTH_ENCRYPTION_SECRET="your-32-character-ultra-secure-secret"

# Search & Research (Serper.dev)
SERPER_API_KEY="your_serper_key"
```

---

## 2. Platform API Credentials
You need to create "Apps" on each developer portal and provide the **Client ID** and **Client Secret**.

### 𝕏 (Twitter) v2
- **Portal:** [developer.twitter.com](https://developer.twitter.com/)
- **Setup:** Enable OAuth 2.0 with PKCE.
- **Redirect URI:** `http://localhost:8800/api/connectors/x/auth/callback`
- **Env Vars:**
  - `OAUTH_X_CLIENT_ID`
  - `OAUTH_X_CLIENT_SECRET`

### Reddit
- **Portal:** [reddit.com/prefs/apps](https://www.reddit.com/prefs/apps)
- **Setup:** Create a "web app".
- **Redirect URI:** `http://localhost:8800/api/connectors/reddit/auth/callback`
- **Env Vars:**
  - `OAUTH_REDDIT_CLIENT_ID`
  - `OAUTH_REDDIT_CLIENT_SECRET`

### Instagram (Meta Graph API)
- **Portal:** [developers.facebook.com](https://developers.facebook.com/)
- **Setup:** Add "Instagram Graph API" and "Facebook Login for Business".
- **Redirect URI:** `http://localhost:8800/api/connectors/instagram/auth/callback`
- **Env Vars:**
  - `OAUTH_INSTAGRAM_CLIENT_ID`
  - `OAUTH_INSTAGRAM_CLIENT_SECRET`

### LinkedIn
- **Portal:** [linkedin.com/developers](https://www.linkedin.com/developers/)
- **Setup:** Create app and request `w_member_social` permissions.
- **Redirect URI:** `http://localhost:8800/api/connectors/linkedin/auth/callback`
- **Env Vars:**
  - `OAUTH_LINKEDIN_CLIENT_ID`
  - `OAUTH_LINKEDIN_CLIENT_SECRET`

---

## 3. Google Sheets Setup
You must create a Google Sheet and share it with your **Service Account Email**.

### Sheet Tabs Required:
Create a single Google Sheet with these exact tab names:
1.  **Content Calendar:** For automated task triggering.
2.  **Bulk Staging:** For high-speed direct drafting.
3.  **X Posts:** Log of published X content.
4.  **Reddit Posts:** Log of published Reddit content.
5.  **Inbound Events:** Real-time log of DMs and Mentions.
6.  **Analytics Hub:** Weekly engagement snapshots.
7.  **Leads & Outreach:** Captured leads from positive sentiment.

---

## 4. Discord Bot (Omnichannel Approval)
To approve posts from your phone, the bot must be active.

- **Env Vars:**
  - `DISCORD_TOKEN`: Your bot token.
  - `INBOX_WEBHOOK_SECRET`: Used for the secure loopback from Discord to the API.
- **Action:** Ensure the bot has "Read Messages" and "Add Reactions" permissions in the channel where you want to receive alerts.

---

## 5. Activation Steps
1.  **Seed Agents:** Run `node scripts/seed-agents.mjs --clear-db` to ensure the Marketing department and agents are correctly installed in your database.
2.  **Connect in UI:** Go to the **Connectors** tab in Claw-Empire and click "Connect" for each platform.
3.  **Set Strategy:** Click **"Analyze & Generate"** to start the first autonomous research cycle.

**Signed:** Gemini CLI
**Date:** March 28, 2026
