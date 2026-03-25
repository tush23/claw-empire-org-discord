# OAuth 2.0 Setup Guide for Social & Productivity Integrations (2026)

This guide provides step-by-step instructions for obtaining the required OAuth **Client ID** and **Client Secret** for the social media and Google Sheets integrations in Claw-Empire.

---

## 1. X (Twitter) API v2
1.  **Portal:** Log in to [developer.x.com](https:  //developer.x.com).
2.  **Project:** Create a **Project** and an **App** within it.
3.  **Authentication:** Scroll to "User authentication settings" and click **Set up**.
4.  **Configure:**
    *   Enable **OAuth 2.0**.
    *   **App Type:** Select **Web App**.
    *   **Callback URI:** `http://localhost:8790/api/oauth/callback/x` (Change domain for production).
    *   **Website URL:** Your app's URL.
5.  **Credentials:** Save to get your **Client ID** and **Client Secret**.
    *   *Note: Client Secret is only shown once.*

---

## 2. Instagram Graph API (via Meta)
1.  **Portal:** Log in to [developers.facebook.com](https://developers.facebook.com).
2.  **Create App:** Select **Other** > **Business**.
3.  **Add Products:** Set up **Instagram Graph API** and **Facebook Login for Business**.
4.  **Basic Settings:** Go to **Settings > Basic** to find your **App ID** (Client ID) and **App Secret**.
5.  **Redirects:** Under **Facebook Login > Settings**, add:
    *   `http://localhost:8790/api/oauth/callback/instagram`
6.  **Tester:** To test without a verified business, go to **App Roles > Roles**, add your Instagram account as an **Instagram Tester**, and accept the invite in your Instagram account settings.

---

## 3. Reddit API
1.  **Portal:** Go to [reddit.com/prefs/apps](https://www.reddit.com/prefs/apps).
2.  **Create App:** Click **"are you a developer? create an app..."**.
3.  **Details:**
    *   **Name:** Claw-Empire.
    *   **App Type:** Select **web app**.
    *   **redirect uri:** `http://localhost:8790/api/oauth/callback/reddit`.
4.  **Credentials:** 
    *   **Client ID:** The string directly under the app name.
    *   **Client Secret:** Labeled as **secret**.

---

## 4. Threads API (via Meta)
1.  **Portal:** Log in to [developers.facebook.com](https://developers.facebook.com).
2.  **Create App:** Select the **Threads** use case.
3.  **Setup:** Go to **Threads > API Setup** in the sidebar.
4.  **Credentials:** Use the **Threads App ID** and **Threads App Secret** found here.
    *   *Note: These are different from your general Facebook App keys.*
5.  **Redirects:** Add `http://localhost:8790/api/oauth/callback/threads`.

---

## 5. Google Sheets API (via Google Cloud)
1.  **Portal:** Go to [console.cloud.google.com](https://console.cloud.google.com).
2.  **API Library:** Search for **"Google Sheets API"** and click **Enable**.
3.  **Consent Screen:** 
    *   Go to **APIs & Services > OAuth consent screen**.
    *   Setup as **External**.
    *   Add `.../auth/spreadsheets` and `.../auth/drive.file` scopes.
4.  **Credentials:**
    *   Go to **APIs & Services > Credentials**.
    *   Click **+ Create Credentials > OAuth client ID**.
    *   **Type:** **Web application**.
    *   **Redirect URIs:** `http://localhost:8790/api/oauth/callback/google`.
5.  **Credentials:** Save to see your **Client ID** and **Client Secret**.

---

## ⚙️ Configuration
After obtaining your keys, add them to your `.env` file:

```env
OAUTH_X_CLIENT_ID="your_id"
OAUTH_X_CLIENT_SECRET="your_secret"

OAUTH_INSTAGRAM_CLIENT_ID="your_id"
OAUTH_INSTAGRAM_CLIENT_SECRET="your_secret"

OAUTH_REDDIT_CLIENT_ID="your_id"
OAUTH_REDDIT_CLIENT_SECRET="your_secret"

OAUTH_THREADS_CLIENT_ID="your_id"
OAUTH_THREADS_CLIENT_SECRET="your_secret"

OAUTH_GOOGLE_CLIENT_ID="your_id"
OAUTH_GOOGLE_CLIENT_SECRET="your_secret"
```
