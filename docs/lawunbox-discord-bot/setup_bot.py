"""
LawUnbox Discord Server Setup Bot
==================================
Run this ONCE on a fresh Discord server.
It reads server_config.json and creates:
  - All roles with correct colors + permissions
  - All categories with correct privacy settings
  - All channels with topics and permission overwrites
  - Welcome message in #welcome
  - Pinned messages in key channels
  - Webhook URLs for automation (Zapier/Make)

USAGE:
  1. Create a Discord bot at https://discord.com/developers/applications
  2. Give it these permissions: Administrator (simplest for setup)
  3. Invite it to your empty server
  4. pip install discord.py
  5. python setup_bot.py
  6. Enter your bot token and server ID when prompted
  7. Done in ~30 seconds
"""

import discord
from discord.ext import commands
import asyncio
import json
import sys
import os

# ─── Load config ───────────────────────────────────────────────
with open("server_config.json", "r", encoding="utf-8") as f:
    CONFIG = json.load(f)

# ─── Permission bit helpers ─────────────────────────────────────
PERM_MAP = {
    "ADMINISTRATOR":        discord.Permissions.administrator,
    "MANAGE_CHANNELS":      discord.Permissions(manage_channels=True),
    "MANAGE_ROLES":         discord.Permissions(manage_roles=True),
    "PIN_MESSAGES":         discord.Permissions(manage_messages=True),
    "MENTION_EVERYONE":     discord.Permissions(mention_everyone=True),
    "SEND_MESSAGES":        discord.Permissions(send_messages=True),
    "READ_MESSAGE_HISTORY": discord.Permissions(read_message_history=True),
    "VIEW_CHANNEL":         discord.Permissions(view_channel=True),
}

def build_permissions(perm_string: str) -> discord.Permissions:
    """Build a discord.Permissions object from a pipe-separated string of flag names."""
    flag_map = {
        "ADMINISTRATOR":        {"administrator": True},
        "MANAGE_CHANNELS":      {"manage_channels": True},
        "MANAGE_ROLES":         {"manage_roles": True},
        "PIN_MESSAGES":         {"manage_messages": True},
        "MENTION_EVERYONE":     {"mention_everyone": True},
        "SEND_MESSAGES":        {"send_messages": True},
        "READ_MESSAGE_HISTORY": {"read_message_history": True},
        "VIEW_CHANNEL":         {"view_channel": True},
    }
    # Administrator is all-or-nothing — return immediately
    for p in perm_string.split("|"):
        if p.strip() == "ADMINISTRATOR":
            return discord.Permissions(administrator=True)
    # Combine all other flags
    kwargs = {}
    for p in perm_string.split("|"):
        p = p.strip()
        if p in flag_map:
            kwargs.update(flag_map[p])
    return discord.Permissions(**kwargs) if kwargs else discord.Permissions.none()

def int_to_color(value: int) -> discord.Color:
    return discord.Color(value)

# ─── Rate-limit safe helper ──────────────────────────────────────
async def safe_create(coro, label=""):
    """Wrap any API call with retry on rate limit."""
    while True:
        try:
            result = await coro
            await asyncio.sleep(0.6)   # gentle throttle between calls
            return result
        except discord.HTTPException as e:
            if e.status == 429:
                retry = e.retry_after if hasattr(e, "retry_after") else 2
                print(f"  ⏳ Rate limited on {label}, waiting {retry:.1f}s...")
                await asyncio.sleep(retry + 0.5)
            else:
                print(f"  ❌ HTTP error on {label}: {e}")
                raise

# ─── Main setup logic ────────────────────────────────────────────
class SetupBot(commands.Bot):
    def __init__(self):
        intents = discord.Intents.default()
        intents.guilds = True
        intents.members = True
        super().__init__(command_prefix="!", intents=intents)
        self.target_guild_id = int(os.environ.get("DISCORD_GUILD_ID", "0"))
        self.setup_done = False

    async def on_ready(self):
        if self.setup_done:
            return
        self.setup_done = True

        print(f"\n✅ Bot connected as {self.user}")
        guild = self.get_guild(self.target_guild_id)
        if not guild:
            print(f"❌ Cannot find guild ID {self.target_guild_id}")
            print("   Make sure the bot is invited to that server.")
            await self.close()
            return

        print(f"🏗  Building server: {CONFIG['server_name']} in '{guild.name}'")
        print("=" * 55)

        try:
            await self.setup_server(guild)
        except Exception as e:
            print(f"\n❌ Setup failed: {e}")
            import traceback
            traceback.print_exc()
        finally:
            print("\n✅ Setup complete! Bot disconnecting.")
            await self.close()

    async def setup_server(self, guild: discord.Guild):
        # ── Step 1: Delete default channels ───────────────────
        print("\n[1/5] Cleaning up default channels...")
        for channel in guild.channels:
            try:
                await safe_create(channel.delete(), f"delete {channel.name}")
                print(f"  🗑  Deleted: #{channel.name}")
            except discord.Forbidden:
                print(f"  ⚠️  Can't delete #{channel.name} (no permission)")

        # ── Step 2: Create roles ───────────────────────────────
        print("\n[2/5] Creating roles...")
        role_objects = {}   # name → discord.Role

        # keep @everyone as-is; create the rest
        for role_def in CONFIG["roles"]:
            name = role_def["name"]
            color = int_to_color(role_def.get("color", 0))
            hoist = role_def.get("hoist", False)
            mentionable = role_def.get("mentionable", False)
            perms = build_permissions(role_def.get("permissions", ""))

            role = await safe_create(
                guild.create_role(
                    name=name,
                    color=color,
                    hoist=hoist,
                    mentionable=mentionable,
                    permissions=perms,
                    reason="LawUnbox setup"
                ),
                f"role {name}"
            )
            role_objects[name] = role
            print(f"  ✅ Role: {name}")

        # ── Step 3: Create categories & channels ───────────────
        print("\n[3/5] Creating categories and channels...")
        webhook_urls = {}   # channel_name → webhook_url

        for cat_def in CONFIG["categories"]:
            cat_name = cat_def["name"]
            is_private = cat_def.get("private", False)
            allowed_role_names = cat_def.get("allowed_roles", [])

            # Build category overwrites
            cat_overwrites = {}

            if is_private:
                # Hide from everyone by default
                cat_overwrites[guild.default_role] = discord.PermissionOverwrite(
                    view_channel=False
                )
                # Show to allowed roles
                for rname in allowed_role_names:
                    role = role_objects.get(rname)
                    if role:
                        cat_overwrites[role] = discord.PermissionOverwrite(
                            view_channel=True,
                            send_messages=True,
                            read_message_history=True
                        )
            else:
                # Public — everyone can see
                cat_overwrites[guild.default_role] = discord.PermissionOverwrite(
                    view_channel=True,
                    read_message_history=True
                )

            category = await safe_create(
                guild.create_category(
                    name=cat_name,
                    overwrites=cat_overwrites,
                    reason="LawUnbox setup"
                ),
                f"category {cat_name}"
            )
            print(f"\n  📁 Category: {cat_name}")

            # Create channels inside category
            for ch_def in cat_def.get("channels", []):
                ch_name = ch_def["name"]
                ch_type = ch_def.get("type", "text")
                ch_topic = ch_def.get("topic", "")
                slowmode = ch_def.get("slowmode", 0)
                early_only = ch_def.get("early_access_only", False)
                readonly_roles = ch_def.get("readonly_roles", [])
                write_roles = ch_def.get("write_roles", [])

                ch_overwrites = dict(cat_overwrites)  # inherit category

                # Early access only override
                if early_only:
                    ch_overwrites[guild.default_role] = discord.PermissionOverwrite(
                        view_channel=False
                    )
                    ea_role = role_objects.get("⭐ Early Access")
                    if ea_role:
                        ch_overwrites[ea_role] = discord.PermissionOverwrite(
                            view_channel=True,
                            send_messages=True,
                            read_message_history=True
                        )
                    wl_role = role_objects.get("📋 Waitlist Member")
                    if wl_role:
                        ch_overwrites[wl_role] = discord.PermissionOverwrite(
                            view_channel=False
                        )

                # Read-only roles (can see, cannot send)
                for rname in readonly_roles:
                    role = role_objects.get(rname)
                    if role:
                        ch_overwrites[role] = discord.PermissionOverwrite(
                            view_channel=True,
                            send_messages=False,
                            read_message_history=True
                        )

                # Write roles (explicitly can send)
                for rname in write_roles:
                    role = role_objects.get(rname)
                    if role:
                        ch_overwrites[role] = discord.PermissionOverwrite(
                            view_channel=True,
                            send_messages=True,
                            read_message_history=True,
                            manage_messages=True
                        )

                # Create the channel
                if ch_type == "voice":
                    channel = await safe_create(
                        guild.create_voice_channel(
                            name=ch_name,
                            category=category,
                            overwrites=ch_overwrites,
                            reason="LawUnbox setup"
                        ),
                        f"voice {ch_name}"
                    )
                else:
                    channel = await safe_create(
                        guild.create_text_channel(
                            name=ch_name,
                            category=category,
                            topic=ch_topic[:1024] if ch_topic else None,
                            slowmode_delay=slowmode,
                            overwrites=ch_overwrites,
                            reason="LawUnbox setup"
                        ),
                        f"channel {ch_name}"
                    )

                    # Create a webhook for automation (Zapier/Make/GitHub)
                    try:
                        webhook = await safe_create(
                            channel.create_webhook(name=f"{ch_name}-webhook"),
                            f"webhook {ch_name}"
                        )
                        webhook_urls[ch_name] = webhook.url
                    except discord.Forbidden:
                        pass  # webhooks need Manage Webhooks perm

                print(f"    ✅ #{ch_name} ({ch_type})")

        # ── Step 4: Post welcome + pinned messages ─────────────
        print("\n[4/5] Posting welcome and pinned messages...")
        for channel in guild.text_channels:
            clean = channel.name.replace("📋", "").replace("🎉", "").replace("📣", "").replace("🚨", "")

            # Welcome message
            if clean.strip() == "welcome":
                msg = await safe_create(
                    channel.send(CONFIG["welcome_message"]),
                    "welcome message"
                )
                await safe_create(msg.pin(), "pin welcome")
                print(f"  📌 Pinned welcome in #{channel.name}")

            # Other pinned messages
            pinned = CONFIG.get("pinned_messages", {})
            for pin_key, pin_text in pinned.items():
                if clean.strip() == pin_key:
                    msg = await safe_create(
                        channel.send(pin_text),
                        f"pin {pin_key}"
                    )
                    await safe_create(msg.pin(), f"pin {pin_key}")
                    print(f"  📌 Pinned message in #{channel.name}")

        # ── Step 5: Save webhook URLs ──────────────────────────
        print("\n[5/5] Saving webhook URLs...")
        with open("webhooks.json", "w") as f:
            json.dump(webhook_urls, f, indent=2)
        print(f"  💾 Saved {len(webhook_urls)} webhook URLs to webhooks.json")
        print("  ↳ Use these URLs in Zapier, Make, or GitHub Actions")

        # ── Print summary ──────────────────────────────────────
        print("\n" + "=" * 55)
        print("🎉 LawUnbox Discord Server Setup Complete!")
        print("=" * 55)
        print(f"  Roles created:    {len(role_objects)}")
        print(f"  Categories:       {len(CONFIG['categories'])}")
        total_ch = sum(len(c['channels']) for c in CONFIG['categories'])
        print(f"  Channels:         {total_ch}")
        print(f"  Webhooks:         {len(webhook_urls)}")
        print("\nNext steps:")
        print("  1. Open webhooks.json → plug URLs into Zapier/Make")
        print("  2. Assign roles to your agent bots")
        print("  3. Set up the daily metrics cron job (see metrics_bot.py)")
        print("  4. Invite your community to #welcome")


# ─── Entry point ────────────────────────────────────────────────
def main():
    print("=" * 55)
    print("  LawUnbox Discord Server Setup")
    print("=" * 55)

    token = os.environ.get("DISCORD_BOT_TOKEN")
    guild_id = os.environ.get("DISCORD_GUILD_ID")

    if not token:
        token = input("\nPaste your Discord Bot Token: ").strip()
    if not guild_id:
        guild_id = input("Paste your Server (Guild) ID: ").strip()

    os.environ["DISCORD_GUILD_ID"] = guild_id

    bot = SetupBot()
    bot.target_guild_id = int(guild_id)

    print(f"\n🔌 Connecting to Discord...")
    bot.run(token)


if __name__ == "__main__":
    main()
