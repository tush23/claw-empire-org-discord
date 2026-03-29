import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { applyBaseSchema } from "../modules/bootstrap/schema/base-schema.ts";
import { applyDefaultSeeds } from "../modules/bootstrap/schema/seeds.ts";
import { applyTaskSchemaMigrations } from "../modules/bootstrap/schema/task-schema-migrations.ts";
import { SQLITE_BUSY_TIMEOUT_MS } from "./runtime.ts";

const pool = new Map<string, DatabaseSync>();

/**
 * Get an organization database connection from the pool, or open a new one.
 */
export function getOrgDb(dbPath: string): DatabaseSync {
  const normalizedPath = path.resolve(dbPath);
  let db = pool.get(normalizedPath);

  if (!db) {
    // Ensure parent directory exists
    const dir = path.dirname(normalizedPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    db = new DatabaseSync(normalizedPath);
    db.exec("PRAGMA journal_mode = WAL");
    db.exec(`PRAGMA busy_timeout = ${SQLITE_BUSY_TIMEOUT_MS}`);
    db.exec("PRAGMA foreign_keys = ON");
    
    pool.set(normalizedPath, db);
  }

  return db;
}

/**
 * Seed an organization database with the required schema and default data.
 */
export function seedOrgDb(db: DatabaseSync): void {
  applyBaseSchema(db);
  applyTaskSchemaMigrations(db);
  applyDefaultSeeds(db);
}

/**
 * Close all active organization database connections.
 */
export function closeAllOrgDbs(): void {
  for (const db of pool.values()) {
    try {
      db.close();
    } catch (err) {
      console.error("[AION] Failed to close org db:", err);
    }
  }
  pool.clear();
}
