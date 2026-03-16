import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { execFileSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { applyBaseSchema } from "../modules/bootstrap/schema/base-schema.ts";

describe("context-tool.mjs CLI", () => {
  const scriptPath = path.join(process.cwd(), "server/scripts/context-tool.mjs");
  const testDbPath = path.join(process.cwd(), "test-context-tool.sqlite");

  beforeEach(() => {
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
    const db = new DatabaseSync(testDbPath);
    applyBaseSchema(db);
    
    // Seed data
    db.exec("INSERT INTO projects (id, name, project_path, core_goal) VALUES ('p1', 'Test Project', '/tmp', 'Goal')");
    db.exec("INSERT INTO project_summaries (id, project_id, summary, token_count) VALUES ('s1', 'p1', 'Latest Summary Content', 123)");
    db.exec("INSERT INTO entity_ledger (id, project_id, entity_type, entity_name, description) VALUES ('e1', 'p1', 'api_endpoint', '/api/v1/users', 'Create users')");
    db.exec("INSERT INTO entity_ledger (id, project_id, entity_type, entity_name, description) VALUES ('e2', 'p1', 'component', 'Button', 'Primary button')");
  });

  afterEach(() => {
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  });

  it("should return the latest project summary", () => {
    const output = execFileSync("node", [scriptPath, "get-summary", "--project-id", "p1", "--db-path", testDbPath]).toString();
    expect(output).toContain("Latest Summary Content");
    expect(output).toContain("token_count: 123");
  });

  it("should return the entity ledger", () => {
    const output = execFileSync("node", [scriptPath, "get-ledger", "--project-id", "p1", "--db-path", testDbPath]).toString();
    expect(output).toContain("/api/v1/users");
    expect(output).toContain("Create users");
    expect(output).toContain("Button");
    expect(output).toContain("Primary button");
  });

  it("should filter entity ledger by type", () => {
    const output = execFileSync("node", [scriptPath, "get-ledger", "--project-id", "p1", "--type", "component", "--db-path", testDbPath]).toString();
    expect(output).toContain("Button");
    expect(output).not.toContain("/api/v1/users");
  });
});
