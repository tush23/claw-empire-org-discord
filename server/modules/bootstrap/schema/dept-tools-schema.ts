// server/modules/bootstrap/schema/dept-tools-schema.ts
import type { DatabaseSync } from 'node:sqlite'

type DbLike = Pick<DatabaseSync, 'exec'>

export function applyDeptToolsSchema(db: DbLike): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS github_tracked_repos (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      repo TEXT NOT NULL,
      department_id TEXT NOT NULL,
      added_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
      UNIQUE(owner, repo)
    );

    CREATE TABLE IF NOT EXISTS qa_test_runs (
      id TEXT PRIMARY KEY,
      task_id TEXT,
      agent_id TEXT,
      suite_name TEXT NOT NULL,
      passed INTEGER NOT NULL DEFAULT 0,
      failed INTEGER NOT NULL DEFAULT 0,
      skipped INTEGER NOT NULL DEFAULT 0,
      duration_ms INTEGER,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','running','passed','failed')),
      output_json TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()*1000)
    );

    CREATE TABLE IF NOT EXISTS ops_health_snapshots (
      id TEXT PRIMARY KEY,
      snapshot_at INTEGER NOT NULL DEFAULT (unixepoch()*1000),
      cpu_percent REAL,
      mem_used_mb REAL,
      mem_total_mb REAL,
      disk_used_gb REAL,
      disk_total_gb REAL,
      process_count INTEGER,
      metadata_json TEXT NOT NULL DEFAULT '{}'
    );
  `)
}
