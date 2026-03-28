import type { DatabaseSync } from "node:sqlite";

type DbLike = Pick<DatabaseSync, "exec">;

export function applyMarketingSchema(db: DbLike): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS marketing_calendar (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      platform TEXT NOT NULL,
      brief TEXT NOT NULL,
      keywords TEXT,
      audience TEXT,
      agent_id TEXT,
      status TEXT DEFAULT 'pending',
      post_url TEXT,
      notes TEXT,
      created_at INTEGER DEFAULT (unixepoch()*1000),
      updated_at INTEGER DEFAULT (unixepoch()*1000)
    );

    CREATE TABLE IF NOT EXISTS marketing_bulk_staging (
      id TEXT PRIMARY KEY,
      platform TEXT NOT NULL,
      content TEXT NOT NULL,
      scheduled_at TEXT,
      media_url TEXT,
      status TEXT DEFAULT 'pending',
      created_at INTEGER DEFAULT (unixepoch()*1000)
    );

    CREATE TABLE IF NOT EXISTS marketing_analytics (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      platform TEXT NOT NULL,
      likes INTEGER DEFAULT 0,
      shares INTEGER DEFAULT 0,
      comments INTEGER DEFAULT 0,
      impressions INTEGER DEFAULT 0,
      post_id TEXT,
      created_at INTEGER DEFAULT (unixepoch()*1000)
    );

    CREATE TABLE IF NOT EXISTS marketing_posts_archive (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      task_id TEXT NOT NULL,
      platform TEXT NOT NULL,
      content TEXT NOT NULL,
      url TEXT NOT NULL,
      status TEXT DEFAULT 'published',
      created_at INTEGER DEFAULT (unixepoch()*1000)
    );

    CREATE TABLE IF NOT EXISTS marketing_inbound_events (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      platform TEXT NOT NULL,
      type TEXT NOT NULL,
      author TEXT NOT NULL,
      content TEXT NOT NULL,
      task_id TEXT,
      created_at INTEGER DEFAULT (unixepoch()*1000)
    );

    CREATE TABLE IF NOT EXISTS marketing_leads_crm (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      platform TEXT NOT NULL,
      handle TEXT NOT NULL,
      content TEXT NOT NULL,
      score INTEGER DEFAULT 0,
      status TEXT DEFAULT 'new',
      created_at INTEGER DEFAULT (unixepoch()*1000)
    );

    CREATE TABLE IF NOT EXISTS marketing_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER DEFAULT (unixepoch()*1000)
    );
  `);
}
