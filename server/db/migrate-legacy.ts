import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DATA_DIR, LEGACY_DB_PATH } from "../config/runtime.ts";

export type MigrationOptions = {
  legacyDbPath?: string;
  dataDir?: string;
  migratedLockPath?: string;
};

/**
 * Migrates a legacy aion.sqlite to the new multi-org structure.
 * Run once on first boot.
 */
export function runLegacyMigration(metaDb: DatabaseSync, options: MigrationOptions = {}): void {
  const legacyDbPath = options.legacyDbPath ?? LEGACY_DB_PATH;
  const dataDir = options.dataDir ?? DATA_DIR;
  const lockPath = options.migratedLockPath ?? path.join(dataDir, ".migrated");

  if (fs.existsSync(lockPath)) {
    return;
  }

  if (!fs.existsSync(legacyDbPath)) {
    // If no legacy DB, just mark as migrated and return
    fs.writeFileSync(lockPath, "done");
    return;
  }

  console.log(`[AION] Legacy database detected at ${legacyDbPath}. Migrating...`);

  try {
    // 1. Determine legacy org name
    let orgName = "Legacy Organization";
    try {
      const legacyDb = new DatabaseSync(legacyDbPath);
      const row = legacyDb.prepare("SELECT value FROM settings WHERE key = 'companyName'").get() as { value: string } | undefined;
      if (row?.value) {
        orgName = row.value;
      }
      legacyDb.close();
    } catch (err) {
      console.warn("[AION] Could not read legacy settings table:", err);
    }

    // 2. Copy legacy DB to data dir
    const newDbPath = path.join(dataDir, "aion-org-legacy.sqlite");
    fs.copyFileSync(legacyDbPath, newDbPath);

    // 3. Register in metaDb
    metaDb.prepare(`
      INSERT INTO orgs (id, name, tagline, db_path, created_by)
      VALUES (?, ?, ?, ?, ?)
    `).run("legacy", orgName, "Migrated from single-user setup", newDbPath, "__system__");

    // 4. Create lock file
    fs.writeFileSync(lockPath, "done");
    console.log(`[AION] Migration complete. Legacy org registered as 'legacy'.`);
  } catch (err) {
    console.error("[AION] Legacy migration failed:", err);
    // Don't write lock file so we can retry
  }
}
