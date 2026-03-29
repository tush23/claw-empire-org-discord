import { describe, expect, it, afterAll, beforeEach, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
// @ts-ignore
import { runLegacyMigration } from "./migrate-legacy.ts";

describe("Legacy Migration", () => {
  let tmpDir: string;
  let legacyDbPath: string;
  let dataDir: string;
  let metaDbPath: string;
  let metaDb: DatabaseSync;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aion-migrate-test-"));
    legacyDbPath = path.join(tmpDir, "aion.sqlite");
    dataDir = path.join(tmpDir, "data");
    metaDbPath = path.join(dataDir, "aion-meta.sqlite");
    
    fs.mkdirSync(dataDir, { recursive: true });
    
    // Create a dummy legacy DB
    const legacyDb = new DatabaseSync(legacyDbPath);
    legacyDb.exec("CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT)");
    legacyDb.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run("companyName", "Legacy Org");
    legacyDb.close();

    // Create meta DB
    metaDb = new DatabaseSync(metaDbPath);
    metaDb.exec(`
      CREATE TABLE orgs (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, tagline TEXT DEFAULT '',
        db_path TEXT NOT NULL UNIQUE, created_by TEXT NOT NULL,
        created_at INTEGER DEFAULT (unixepoch()*1000)
      )
    `);
  });

  afterAll(() => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch { /* ignore */ }
  });

  it("should migrate legacy db if it exists and lock file is missing", () => {
    runLegacyMigration(metaDb, {
      legacyDbPath,
      dataDir,
      migratedLockPath: path.join(dataDir, ".migrated")
    });

    // Check if lock file exists
    expect(fs.existsSync(path.join(dataDir, ".migrated"))).toBe(true);

    // Check if org exists in metaDb
    const org = metaDb.prepare("SELECT * FROM orgs WHERE id = 'legacy'").get() as any;
    expect(org).toBeDefined();
    expect(org.name).toBe("Legacy Org");
    expect(org.db_path).toContain("aion-org-legacy.sqlite");

    // Check if file was copied
    expect(fs.existsSync(org.db_path)).toBe(true);
  });

  it("should skip migration if lock file exists", () => {
    const lockPath = path.join(dataDir, ".migrated");
    fs.writeFileSync(lockPath, "done");
    
    runLegacyMigration(metaDb, {
      legacyDbPath,
      dataDir,
      migratedLockPath: lockPath
    });

    const org = metaDb.prepare("SELECT * FROM orgs WHERE id = 'legacy'").get();
    expect(org).toBeUndefined();
  });

  it("should mark as migrated if legacy db does not exist", () => {
    const lockPath = path.join(dataDir, ".migrated_none");
    runLegacyMigration(metaDb, {
      legacyDbPath: path.join(tmpDir, "non-existent.sqlite"),
      dataDir,
      migratedLockPath: lockPath
    });

    expect(fs.existsSync(lockPath)).toBe(true);
    const org = metaDb.prepare("SELECT * FROM orgs WHERE id = 'legacy'").get();
    expect(org).toBeUndefined();
  });
});
