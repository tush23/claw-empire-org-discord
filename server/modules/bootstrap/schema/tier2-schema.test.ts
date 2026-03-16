import { describe, it, expect, beforeEach } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { applyBaseSchema } from "./base-schema.ts";

describe("Base Schema - Tier 2 Memory Tables", () => {
  let db: DatabaseSync;

  beforeEach(() => {
    db = new DatabaseSync(":memory:");
    applyBaseSchema(db);
  });

  it("should have project_summaries table", () => {
    const table = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='project_summaries'").get() as any;
    expect(table).toBeDefined();
    expect(table.name).toBe("project_summaries");
  });

  it("should have entity_ledger table", () => {
    const table = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='entity_ledger'").get() as any;
    expect(table).toBeDefined();
    expect(table.name).toBe("entity_ledger");
  });

  it("should allow inserting into project_summaries", () => {
    db.exec("INSERT INTO projects (id, name, project_path, core_goal) VALUES ('p1', 'Test Project', '/tmp', 'Goal')");
    db.prepare("INSERT INTO project_summaries (id, project_id, summary, token_count) VALUES (?, ?, ?, ?)")
      .run("s1", "p1", "This is a summary", 100);
    
    const row = db.prepare("SELECT * FROM project_summaries WHERE id = 's1'").get() as any;
    expect(row.summary).toBe("This is a summary");
    expect(row.token_count).toBe(100);
  });

  it("should allow inserting into entity_ledger", () => {
    db.exec("INSERT INTO projects (id, name, project_path, core_goal) VALUES ('p1', 'Test Project', '/tmp', 'Goal')");
    db.prepare("INSERT INTO entity_ledger (id, project_id, entity_type, entity_name, description) VALUES (?, ?, ?, ?, ?)")
      .run("e1", "p1", "api_endpoint", "/api/test", "Test endpoint");
    
    const row = db.prepare("SELECT * FROM entity_ledger WHERE id = 'e1'").get() as any;
    expect(row.entity_name).toBe("/api/test");
    expect(row.entity_type).toBe("api_endpoint");
  });
});
