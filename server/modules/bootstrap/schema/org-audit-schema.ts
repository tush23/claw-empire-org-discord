// server/modules/bootstrap/schema/org-audit-schema.ts
import type { DatabaseSync } from 'node:sqlite'

type DbLike = Pick<DatabaseSync, 'exec'>

export function applyOrgAuditSchema(db: DbLike): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS org_action_log (
      id TEXT PRIMARY KEY,
      actor_type TEXT NOT NULL CHECK(actor_type IN ('ceo','agent','system','connector')),
      actor_id TEXT,
      action TEXT NOT NULL,
      entity_type TEXT,
      entity_id TEXT,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
    );
    CREATE INDEX IF NOT EXISTS idx_org_action_log_created ON org_action_log(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_org_action_log_actor ON org_action_log(actor_id, actor_type);

    CREATE TABLE IF NOT EXISTS org_performance_snapshots (
      id TEXT PRIMARY KEY,
      snapshot_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
      total_tasks INTEGER NOT NULL DEFAULT 0,
      done_tasks INTEGER NOT NULL DEFAULT 0,
      active_agents INTEGER NOT NULL DEFAULT 0,
      total_agents INTEGER NOT NULL DEFAULT 0,
      pending_drafts INTEGER NOT NULL DEFAULT 0,
      metadata_json TEXT NOT NULL DEFAULT '{}'
    );
  `)
}
