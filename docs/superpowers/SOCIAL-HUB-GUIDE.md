# User Guide: Local Social & Data Hub

The Social & Data Hub migrates the "Autonomous Marketing Ecosystem" from Google Sheets to a local-first, high-performance database within Claw-Empire.

## 🚀 Key Features
- **Local Analytics:** Track engagement (likes, shares, comments) across all social platforms locally.
- **Lead Management:** A dedicated CRM view for social media leads with automated scoring.
- **Content Calendar:** View and manage upcoming posts in a centralized dashboard.
- **Bidirectional Sync:** Keep your local data in sync with Google Sheets (optional).

## 🛠 Setup & Configuration

### 1. Choose Storage Mode
Go to **Settings > General** and find the **Marketing Storage Mode** option:
- **Google Sheets Only:** Default behavior. Agents read/write directly to Sheets.
- **Hybrid (Recommended):** Agents use Local DB for speed, but you can manually sync from Sheets.
- **Local Database Only:** High performance. No Google Sheets required.

### 2. Initial Migration
If you have existing data in Google Sheets:
1. Ensure your **Google Sheets Connector** is connected in the **Connectors** tab.
2. Go to the **Marketing Hub** via the sidebar (🚀 icon).
3. Click **Sync from Sheets**.
4. The system will pull all rows from your Content Calendar, Analytics, and CRM tabs into the local database.

## 🤖 Agent Integration
Your AI agents automatically respect the **Storage Mode** setting.
- If **Local** or **Hybrid** is enabled, agent tools like `read_sheet` for the "Content Calendar" will fetch data from your local DB instead of waiting for Google API calls.
- Leads discovered by agents will be logged to the **Leads & CRM** view in the Hub.

## 📊 Viewing Data
- **Calendar:** Track what's being posted and when.
- **CRM / Leads:** Review potential customers found on X, Reddit, etc.
- **Inbound Feed:** (Coming Soon) Real-time view of social mentions.

---
**Version:** 1.0.0
**Branch:** `feat/social-data-hub`
