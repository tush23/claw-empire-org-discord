import { describe, expect, it, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
// @ts-ignore - will exist after implementation
import { metaDb, DATA_DIR, META_DB_PATH } from "./meta.ts";

describe("Meta Database", () => {
  it("should export DATA_DIR and META_DB_PATH", () => {
    expect(DATA_DIR).toBeDefined();
    expect(META_DB_PATH).toBeDefined();
    expect(META_DB_PATH).toContain("aion-meta.sqlite");
  });

  it("should have initialized the meta database with correct tables", () => {
    expect(metaDb).toBeDefined();
    
    const tables = metaDb.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[];
    const tableNames = tables.map(t => t.name);
    
    expect(tableNames).toContain("users");
    expect(tableNames).toContain("orgs");
    expect(tableNames).toContain("org_members");
    expect(tableNames).toContain("sessions");
  });

  it("users table should have correct columns", () => {
    const columns = metaDb.prepare("PRAGMA table_info(users)").all() as { name: string }[];
    const columnNames = columns.map(c => c.name);
    
    expect(columnNames).toContain("id");
    expect(columnNames).toContain("name");
    expect(columnNames).toContain("email");
    expect(columnNames).toContain("password_hash");
    expect(columnNames).toContain("created_at");
  });

  it("orgs table should have correct columns", () => {
    const columns = metaDb.prepare("PRAGMA table_info(orgs)").all() as { name: string }[];
    const columnNames = columns.map(c => c.name);
    
    expect(columnNames).toContain("id");
    expect(columnNames).toContain("name");
    expect(columnNames).toContain("tagline");
    expect(columnNames).toContain("db_path");
    expect(columnNames).toContain("created_by");
    expect(columnNames).toContain("created_at");
  });
});
