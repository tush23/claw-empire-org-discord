import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { DATA_DIR, META_DB_PATH } from "../config/runtime.ts";

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export { DATA_DIR, META_DB_PATH };

/**
 * Meta Database
 * Manages global state: Users, Organizations, and Sessions.
 */
export const metaDb = new DatabaseSync(META_DB_PATH);

// Initialize Meta Schema
metaDb.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at INTEGER DEFAULT (unixepoch()*1000)
  );

  CREATE TABLE IF NOT EXISTS orgs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    tagline TEXT DEFAULT '',
    db_path TEXT NOT NULL UNIQUE,
    created_by TEXT NOT NULL REFERENCES users(id),
    created_at INTEGER DEFAULT (unixepoch()*1000)
  );

  CREATE TABLE IF NOT EXISTS org_members (
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    org_id  TEXT REFERENCES orgs(id)  ON DELETE CASCADE,
    role TEXT DEFAULT 'owner',
    PRIMARY KEY (user_id, org_id)
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    active_org_id TEXT REFERENCES orgs(id) ON DELETE SET NULL,
    expires_at INTEGER NOT NULL,
    last_seen_at INTEGER DEFAULT (unixepoch()*1000)
  );
`);

console.log(`[AION] Meta database initialized at ${META_DB_PATH}`);
