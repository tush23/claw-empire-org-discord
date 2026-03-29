import { describe, expect, it, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
// @ts-ignore
import { getOrgDb, seedOrgDb, closeAllOrgDbs } from "./org-pool.ts";

describe("Org Database Pool", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aion-pool-test-"));
  const testDbPath = path.join(tmpDir, "test-org.sqlite");

  afterAll(() => {
    closeAllOrgDbs();
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch { /* ignore */ }
  });

  it("getOrgDb should return a DatabaseSync instance and cache it", () => {
    const db1 = getOrgDb(testDbPath);
    expect(db1).toBeDefined();
    expect(fs.existsSync(testDbPath)).toBe(true);

    const db2 = getOrgDb(testDbPath);
    expect(db1).toBe(db2); // Cached
  });

  it("seedOrgDb should apply the base schema", () => {
    const db = getOrgDb(testDbPath);
    seedOrgDb(db);

    // Check if a table from base schema exists
    const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='agents'").get();
    expect(row).toBeDefined();
  });
});
