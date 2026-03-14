"""
LawUnbox Daily Metrics Bot
============================
Runs 24/7. Posts automatic daily metrics to #metrics-daily at 9AM.
Watches Google Sheets for new signups → posts to #waitlist-wins.
Posts deployment notifications from GitHub webhooks.

USAGE:
  1. Set environment variables (see .env.example)
  2. python metrics_bot.py

INTEGRATIONS:
  - Google Sheets API (waitlist data)
  - Discord webhooks (channel posting)
  - Optional: GitHub webhooks receiver
"""

import discord
from discord.ext import commands, tasks
import aiohttp
import asyncio
import json
import os
from datetime import datetime, timezone
import gspread                          # pip install gspread
from google.oauth2.service_account import Credentials  # pip install google-auth

# ─── Config from environment ────────────────────────────────────
BOT_TOKEN        = os.environ.get("DISCORD_BOT_TOKEN", "")
GUILD_ID         = int(os.environ.get("DISCORD_GUILD_ID", "0"))
SHEETS_CREDS_FILE= os.environ.get("GOOGLE_CREDS_JSON", "google_creds.json")
SPREADSHEET_ID   = os.environ.get("SPREADSHEET_ID", "")
SHEET_TAB        = os.environ.get("SHEET_TAB", "Waitlist")
METRICS_CHANNEL  = os.environ.get("METRICS_CHANNEL", "metrics-daily")
WINS_CHANNEL     = os.environ.get("WINS_CHANNEL", "waitlist-wins")  # 🎉waitlist-wins
ANNOUNCES_CHANNEL= os.environ.get("ANNOUNCES_CHANNEL", "announcements")

# Milestones to celebrate publicly
MILESTONES = [50, 100, 250, 500, 750, 1000, 1250, 1500, 2000]

# ─── Google Sheets helper ────────────────────────────────────────
def get_sheet_data():
    """Pull waitlist data from Google Sheets."""
    try:
        scopes = ["https://spreadsheets.google.com/feeds",
                  "https://www.googleapis.com/auth/drive"]
        creds = Credentials.from_service_account_file(SHEETS_CREDS_FILE, scopes=scopes)
        gc = gspread.authorize(creds)
        sheet = gc.open_by_key(SPREADSHEET_ID).worksheet(SHEET_TAB)
        records = sheet.get_all_records()
        return records
    except Exception as e:
        print(f"⚠️  Sheets error: {e}")
        return []

def compute_metrics(records):
    """Compute signup stats from sheet records."""
    today = datetime.now(timezone.utc).date()
    yesterday = today.replace(day=today.day - 1) if today.day > 1 else today

    total = len(records)
    today_signups = 0
    yesterday_signups = 0
    sources = {}

    for row in records:
        # Adjust column names to match your sheet headers
        ts_raw = row.get("Timestamp", row.get("timestamp", ""))
        source = row.get("Source", row.get("source", "Direct"))

        try:
            ts = datetime.fromisoformat(str(ts_raw)).date()
            if ts == today:
                today_signups += 1
            elif ts == yesterday:
                yesterday_signups += 1
        except (ValueError, TypeError):
            pass

        sources[source] = sources.get(source, 0) + 1

    # Top source
    top_source = max(sources, key=sources.get) if sources else "Unknown"
    top_pct = round(sources[top_source] / total * 100) if total > 0 else 0

    # WoW delta
    wow_delta = today_signups - yesterday_signups
    wow_arrow = "▲" if wow_delta >= 0 else "▼"

    return {
        "total": total,
        "today": today_signups,
        "yesterday": yesterday_signups,
        "wow_delta": wow_delta,
        "wow_arrow": wow_arrow,
        "top_source": top_source,
        "top_pct": top_pct,
        "sources": sources,
    }

# ─── Bot class ──────────────────────────────────────────────────
class MetricsBot(commands.Bot):
    def __init__(self):
        intents = discord.Intents.default()
        intents.guilds = True
        intents.members = True
        super().__init__(command_prefix="!", intents=intents)
        self._last_known_total = 0
        self._milestone_posted = set()

    async def on_ready(self):
        print(f"✅ Metrics bot ready as {self.user}")
        guild = self.get_guild(GUILD_ID)
        if not guild:
            print("❌ Guild not found")
            return

        # Start background tasks
        self.daily_metrics.start()
        self.watch_signups.start()
        print("🔁 Background tasks started")

    def _find_channel(self, guild, name_fragment):
        """Find a channel whose name contains the given fragment."""
        for ch in guild.text_channels:
            clean = ch.name.lower().replace("🎉","").replace("📣","").replace("🚨","").replace("📋","").strip()
            if name_fragment.lower() in clean:
                return ch
        return None

    # ── Task 1: Daily metrics at 9AM ──────────────────────────
    @tasks.loop(hours=1)
    async def daily_metrics(self):
        now = datetime.now(timezone.utc)
        if now.hour != 9:           # Only fire at 9AM UTC
            return

        guild = self.get_guild(GUILD_ID)
        if not guild:
            return

        channel = self._find_channel(guild, METRICS_CHANNEL)
        if not channel:
            return

        records = get_sheet_data()
        if not records:
            await channel.send("⚠️ **Metrics Bot**: Could not reach Google Sheets. Check credentials.")
            return

        m = compute_metrics(records)

        embed = discord.Embed(
            title="📊 Daily LawUnbox Metrics",
            color=0xF59E0B,
            timestamp=datetime.now(timezone.utc)
        )
        embed.add_field(
            name="Waitlist Total",
            value=f"**{m['total']:,}** signups",
            inline=True
        )
        embed.add_field(
            name="New Today",
            value=f"+**{m['today']}** {m['wow_arrow']}{abs(m['wow_delta'])} vs yesterday",
            inline=True
        )
        embed.add_field(
            name="Top Source",
            value=f"**{m['top_source']}** ({m['top_pct']}%)",
            inline=True
        )

        # Source breakdown
        source_lines = "\n".join(
            f"`{src}` — {cnt} ({round(cnt/m['total']*100)}%)"
            for src, cnt in sorted(m['sources'].items(), key=lambda x: -x[1])
        ) if m['sources'] else "No source data"

        embed.add_field(name="Source Breakdown", value=source_lines, inline=False)
        embed.set_footer(text="Analytics Agent • Auto-posted daily at 9AM")

        await channel.send(embed=embed)
        print(f"✅ Daily metrics posted: {m['total']} total, +{m['today']} today")

    @daily_metrics.before_loop
    async def before_daily(self):
        await self.wait_until_ready()

    # ── Task 2: Watch for new signups every 5 minutes ─────────
    @tasks.loop(minutes=5)
    async def watch_signups(self):
        guild = self.get_guild(GUILD_ID)
        if not guild:
            return

        records = get_sheet_data()
        total = len(records)

        if total == self._last_known_total:
            return  # No new signups

        new_count = total - self._last_known_total
        self._last_known_total = total

        wins_channel = self._find_channel(guild, WINS_CHANNEL)
        if not wins_channel:
            return

        # Post new signup notification
        if new_count == 1:
            latest = records[-1]
            email = latest.get("Email", latest.get("email", "someone"))
            source = latest.get("Source", latest.get("source", "unknown"))
            await wins_channel.send(
                f"🎉 **New signup!** #{total:,} — `{email}` via **{source}**"
            )
        else:
            await wins_channel.send(
                f"🎉 **{new_count} new signups!** Total: **{total:,}**"
            )

        # Milestone celebrations
        for milestone in MILESTONES:
            if (total >= milestone and
                milestone not in self._milestone_posted and
                self._last_known_total - new_count < milestone):

                self._milestone_posted.add(milestone)

                # Post in wins channel with embed
                embed = discord.Embed(
                    title=f"🚀 MILESTONE: {milestone:,} Waitlist Signups!",
                    description=f"LawUnbox just hit **{milestone:,} signups** on the waitlist.\nMomentum is building. Let's keep going! 💪",
                    color=0xC9A84C,
                    timestamp=datetime.now(timezone.utc)
                )
                embed.set_footer(text="LawUnbox Growth Bot")
                await wins_channel.send("@here", embed=embed)

                # Also post in announcements
                ann_channel = self._find_channel(guild, ANNOUNCES_CHANNEL)
                if ann_channel:
                    await ann_channel.send(
                        f"📣 **{milestone:,} people are waiting for LawUnbox.** "
                        f"The waitlist is live at lawunbox.com 🚀"
                    )

                print(f"🎊 Milestone posted: {milestone}")

        print(f"👥 Signup update: {total} total (+{new_count})")

    @watch_signups.before_loop
    async def before_watch(self):
        await self.wait_until_ready()
        # Seed with current count silently
        records = get_sheet_data()
        self._last_known_total = len(records)
        print(f"📊 Seeded signup count: {self._last_known_total}")

    # ── Slash command: /signup-count ───────────────────────────
    @discord.app_commands.command(name="signup-count", description="Get current waitlist count")
    async def signup_count(self, interaction: discord.Interaction):
        await interaction.response.defer()
        records = get_sheet_data()
        m = compute_metrics(records)

        embed = discord.Embed(
            title="📋 Current Waitlist Status",
            color=0x5865F2,
            timestamp=datetime.now(timezone.utc)
        )
        embed.add_field(name="Total Signups", value=f"**{m['total']:,}**", inline=True)
        embed.add_field(name="Today", value=f"+{m['today']}", inline=True)
        embed.add_field(name="Top Source", value=m['top_source'], inline=True)
        await interaction.followup.send(embed=embed)


def main():
    if not BOT_TOKEN:
        print("❌ Set DISCORD_BOT_TOKEN environment variable")
        return
    if not GUILD_ID:
        print("❌ Set DISCORD_GUILD_ID environment variable")
        return

    bot = MetricsBot()
    bot.run(BOT_TOKEN)


if __name__ == "__main__":
    main()
