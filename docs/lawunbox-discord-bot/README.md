# ⚖️ LawUnbox Discord Server — Automated Setup

Build your entire Discord server in ~60 seconds with one Python script.
No manual channel creation. No clicking around. Just run and done.

---

## What this does

| Script | What it creates |
|--------|----------------|
| `setup_bot.py` | All roles, categories, channels, permissions, welcome messages, pinned messages, webhooks |
| `metrics_bot.py` | Daily 9AM metrics posts, live signup counter, milestone celebrations |
| `github_notifier.py` | GitHub push/PR/deploy notifications → #deployments + #code-review |

---

## Quick Start (3 steps)

### Step 1 — Create a Discord Bot

1. Go to https://discord.com/developers/applications
2. Click **New Application** → name it "LawUnbox Bot"
3. Go to **Bot** tab → click **Reset Token** → copy the token
4. Under **Privileged Gateway Intents** → enable:
   - Server Members Intent ✅
   - Message Content Intent ✅
5. Go to **OAuth2 → URL Generator**:
   - Scopes: `bot`, `applications.commands`
   - Bot permissions: `Administrator`
6. Copy the generated URL → open it → invite bot to your server

### Step 2 — Install & configure

```bash
# Clone / download these files
cd lawunbox-discord-bot

# Install dependencies
pip install discord.py gspread google-auth

# Copy and fill in your env vars
cp .env.example .env
# Edit .env with your bot token and server ID
```

### Step 3 — Run setup

```bash
# Set env vars (or it will prompt you)
export DISCORD_BOT_TOKEN="your_token_here"
export DISCORD_GUILD_ID="your_server_id_here"

# Run once — builds entire server
python setup_bot.py
```

That's it. Your entire server is built.

---

## What gets created

### Roles (9 total)
```
👑 CEO Agent          — Gold    — Administrator
⚙️ Engineering Lead   — Blue    — Manage Channels
🧩 Product Lead       — Purple  — Manage Channels
📊 Data Lead          — Orange  — Manage Channels
🔧 Ops Lead           — Green   — Manage Channels + Mention Everyone
📈 Growth Lead        — Red     — Manage Channels
🤖 Agent              — Indigo  — Standard member
⭐ Early Access       — Teal    — Community channels only
📋 Waitlist Member    — Grey    — Public channels only
```

### Categories & Channels (7 categories, 28 channels)
```
👑 EXECUTIVE (private — leads only)
  📣announcements  ceo-briefings  okr-tracker  decisions-log

⚙️ ENGINEERING (private — eng team)
  arch-decisions  flutter-dev  backend-dev  qa-testing
  security-alerts  code-review  🔊eng-standup

🧩 PRODUCT (private — product + eng leads)
  roadmap  feature-specs  ux-designs  user-research  copy-review

📊 DATA & AI (private — data team + all leads can read)
  metrics-daily  ml-experiments  pipeline-health

🔧 OPERATIONS (private — ops team)
  🚨incidents  deployments  support-queue  cost-tracking

📈 GROWTH (private — growth + product + data)
  🎉waitlist-wins  content-calendar  partnerships  paid-ads

🌐 COMMUNITY (public — all members)
  📋welcome  general  early-access  feature-requests
  bug-reports  🔊community-calls
```

---

## After setup

### 1. Connect Google Sheets → #waitlist-wins

Set up the metrics bot with your Google Sheets credentials:

```bash
# Create a Google Service Account:
# console.cloud.google.com → APIs → Google Sheets API → Credentials
# Download the JSON key file → save as google_creds.json

export SPREADSHEET_ID="your_sheet_id_from_url"
export SHEET_TAB="Waitlist"

python metrics_bot.py
```

Your Google Sheet should have these columns:
```
Email | Timestamp | Source | Name (optional)
```

### 2. Connect GitHub → #deployments

```bash
# After setup_bot.py runs, webhooks.json has your webhook URLs
cat webhooks.json

# Set the webhook URLs as env vars
export DEPLOYMENTS_WEBHOOK="https://discord.com/api/webhooks/..."
export CODE_REVIEW_WEBHOOK="https://discord.com/api/webhooks/..."

# Deploy github_notifier.py to Railway/Render (free tier):
# railway up   OR   render deploy

# Then in GitHub repo → Settings → Webhooks → Add webhook:
# Payload URL: https://your-app.railway.app/github
# Content type: application/json
# Events: Pushes, Pull requests, Deployments
```

### 3. Set up Zapier for non-dev automations

After setup, `webhooks.json` contains webhook URLs for every channel.
Use these in Zapier/Make triggers:

```
Zapier trigger: Google Sheets → New Row
Zapier action:  Webhooks → POST to waitlist-wins webhook URL
Body: { "content": "🎉 New signup: {{email}}" }
```

---

## Running continuously

For the metrics bot to post daily, it needs to run 24/7.

**Free options:**
- Railway.app (free tier) — `railway up`
- Render.com (free tier) — connect GitHub repo
- Fly.io — `fly deploy`
- Your own VPS — `nohup python metrics_bot.py &`

**Or just run the setup bot once** (it only needs to run once to build the server),
and use Zapier for the recurring automations.

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| "Cannot find guild" | Make sure bot is invited to the server with Admin permission |
| "Missing Permissions" | Bot needs Administrator permission in server settings |
| "Rate limited" | Script handles this automatically — just wait |
| Channels in wrong order | Discord doesn't guarantee order; drag to reorder manually |
| Webhooks.json empty | Bot needs "Manage Webhooks" permission |

---

## File structure

```
lawunbox-discord-bot/
├── setup_bot.py        # Run once — builds entire server
├── metrics_bot.py      # Run 24/7 — daily metrics + signup tracking
├── github_notifier.py  # Deploy to server — GitHub → Discord
├── server_config.json  # Edit this to customise server structure
├── .env.example        # Copy to .env and fill in your values
├── webhooks.json       # Auto-generated after setup — webhook URLs
└── README.md           # This file
```
