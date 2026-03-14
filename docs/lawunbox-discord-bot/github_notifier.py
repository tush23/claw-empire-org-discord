"""
GitHub → Discord Deployment Notifier
======================================
Listens for GitHub webhook events (push, pull_request, deployment_status)
and posts structured notifications to #deployments and #code-review.

Deploy this as a lightweight server (e.g., Railway, Fly.io, Render — free tier).
Then add the URL as a GitHub webhook in your repo settings.

USAGE:
  pip install fastapi uvicorn aiohttp
  WEBHOOK_SECRET=xxx DEPLOYMENTS_WEBHOOK=https://discord.com/... python github_notifier.py
"""

import hashlib
import hmac
import json
import os
import aiohttp
import asyncio
from datetime import datetime, timezone

try:
    from fastapi import FastAPI, Request, HTTPException
    import uvicorn
    HAS_FASTAPI = True
except ImportError:
    HAS_FASTAPI = False
    print("⚠️  FastAPI not installed. Run: pip install fastapi uvicorn")

# ─── Discord webhook URLs (from webhooks.json after setup) ──────
WEBHOOKS = {
    "deployments":   os.environ.get("DEPLOYMENTS_WEBHOOK", ""),
    "code_review":   os.environ.get("CODE_REVIEW_WEBHOOK", ""),
    "incidents":     os.environ.get("INCIDENTS_WEBHOOK", ""),
    "waitlist_wins": os.environ.get("WAITLIST_WINS_WEBHOOK", ""),
}
GITHUB_SECRET = os.environ.get("WEBHOOK_SECRET", "")

# ─── Helpers ────────────────────────────────────────────────────
def verify_signature(payload: bytes, signature: str) -> bool:
    if not GITHUB_SECRET:
        return True  # Skip verification in dev
    mac = hmac.new(GITHUB_SECRET.encode(), payload, hashlib.sha256)
    expected = f"sha256={mac.hexdigest()}"
    return hmac.compare_digest(expected, signature)

async def post_to_discord(webhook_url: str, embed: dict):
    if not webhook_url:
        print(f"⚠️  No webhook URL configured")
        return
    async with aiohttp.ClientSession() as session:
        payload = {"embeds": [embed]}
        async with session.post(webhook_url, json=payload) as resp:
            if resp.status not in (200, 204):
                print(f"❌ Discord webhook failed: {resp.status}")

# ─── Event handlers ──────────────────────────────────────────────
async def handle_push(data: dict):
    """New code pushed to a branch."""
    repo = data["repository"]["name"]
    branch = data["ref"].replace("refs/heads/", "")
    pusher = data["pusher"]["name"]
    commits = data.get("commits", [])
    commit_count = len(commits)

    if commit_count == 0:
        return

    latest_msg = commits[-1]["message"].split("\n")[0][:100] if commits else "No message"
    compare_url = data.get("compare", "")

    color = 0x5865F2 if branch == "main" else 0x57F287
    title = f"{'🚀' if branch == 'main' else '📝'} Push to `{branch}`"

    embed = {
        "title": title,
        "description": f"**{commit_count}** commit{'s' if commit_count > 1 else ''} by `{pusher}`",
        "color": color,
        "fields": [
            {"name": "Latest commit", "value": f"`{latest_msg}`", "inline": False},
            {"name": "Repo", "value": repo, "inline": True},
            {"name": "Branch", "value": branch, "inline": True},
        ],
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "footer": {"text": "GitHub → Discord • DevOps Agent"}
    }

    if compare_url:
        embed["url"] = compare_url

    # Post to deployments if main branch, else code-review
    target = "deployments" if branch == "main" else "code_review"
    await post_to_discord(WEBHOOKS[target], embed)
    print(f"✅ Push notification sent ({branch}): {commit_count} commits")

async def handle_pull_request(data: dict):
    """PR opened, updated, or merged."""
    action = data["action"]
    pr = data["pull_request"]
    title = pr["title"]
    url = pr["html_url"]
    author = pr["user"]["login"]
    base = pr["base"]["ref"]
    head = pr["head"]["ref"]
    body = (pr.get("body") or "")[:200]

    if action not in ("opened", "synchronize", "closed"):
        return

    if action == "closed" and pr.get("merged"):
        action_label = "✅ Merged"
        color = 0x57F287
    elif action == "opened":
        action_label = "🔀 Opened"
        color = 0x5865F2
    elif action == "synchronize":
        action_label = "🔄 Updated"
        color = 0xFEE75C
    else:
        return

    embed = {
        "title": f"{action_label} PR: {title[:80]}",
        "url": url,
        "description": body or "No description",
        "color": color,
        "fields": [
            {"name": "Author", "value": f"`{author}`", "inline": True},
            {"name": "Merge", "value": f"`{head}` → `{base}`", "inline": True},
        ],
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "footer": {"text": "GitHub PR • Code Review Agent"}
    }

    await post_to_discord(WEBHOOKS["code_review"], embed)
    print(f"✅ PR notification sent: {action_label} - {title[:50]}")

async def handle_deployment_status(data: dict):
    """Deployment status update (success/failure)."""
    state = data["deployment_status"]["state"]
    env = data["deployment"]["environment"]
    repo = data["repository"]["name"]
    deploy_url = data["deployment_status"].get("target_url", "")

    state_map = {
        "success": ("✅ Deployed", 0x57F287),
        "failure": ("❌ Deploy Failed", 0xED4245),
        "pending": ("⏳ Deploying...", 0xFEE75C),
        "in_progress": ("🔄 In Progress", 0x5865F2),
    }
    label, color = state_map.get(state, ("❓ Unknown", 0x72767D))

    embed = {
        "title": f"{label}: {repo} → {env}",
        "color": color,
        "fields": [
            {"name": "Environment", "value": env, "inline": True},
            {"name": "Status", "value": state, "inline": True},
        ],
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "footer": {"text": "GitHub Deployment • DevOps Agent"}
    }
    if deploy_url:
        embed["url"] = deploy_url
        embed["fields"].append({"name": "URL", "value": deploy_url, "inline": False})

    target = "incidents" if state == "failure" else "deployments"
    await post_to_discord(WEBHOOKS[target], embed)
    print(f"✅ Deployment status: {label}")

# ─── FastAPI server ──────────────────────────────────────────────
if HAS_FASTAPI:
    app = FastAPI(title="LawUnbox GitHub Webhook Receiver")

    @app.post("/github")
    async def github_webhook(request: Request):
        payload = await request.body()
        signature = request.headers.get("X-Hub-Signature-256", "")
        event = request.headers.get("X-GitHub-Event", "")

        if not verify_signature(payload, signature):
            raise HTTPException(status_code=403, detail="Invalid signature")

        data = json.loads(payload)

        handlers = {
            "push": handle_push,
            "pull_request": handle_pull_request,
            "deployment_status": handle_deployment_status,
        }

        handler = handlers.get(event)
        if handler:
            asyncio.create_task(handler(data))

        return {"status": "ok", "event": event}

    @app.get("/health")
    async def health():
        return {"status": "ok", "webhooks": {k: bool(v) for k, v in WEBHOOKS.items()}}

    def main():
        port = int(os.environ.get("PORT", 8000))
        print(f"🚀 GitHub notifier running on port {port}")
        uvicorn.run(app, host="0.0.0.0", port=port)

else:
    def main():
        print("Install FastAPI: pip install fastapi uvicorn")

if __name__ == "__main__":
    main()
