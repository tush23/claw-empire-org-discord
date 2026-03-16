import { describe, it, expect, beforeEach } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { applyBaseSchema } from "../bootstrap/schema/base-schema.ts";
import { createPersistenceService } from "./persistence.ts";

describe("PersistenceService", () => {
  let db: DatabaseSync;
  let service: ReturnType<typeof createPersistenceService>;

  beforeEach(() => {
    db = new DatabaseSync(":memory:");
    applyBaseSchema(db);
    service = createPersistenceService(db);
    
    // Seed project
    db.exec("INSERT INTO projects (id, name, project_path, core_goal) VALUES ('p1', 'Test Project', '/tmp', 'Goal')");
  });

  it("should save and retrieve the latest project summary", () => {
    service.saveProjectSummary({
      project_id: "p1",
      summary: "First summary",
      token_count: 50
    });
    
    service.saveProjectSummary({
      project_id: "p1",
      summary: "Second summary",
      token_count: 100
    });
    
    const latest = service.getLatestProjectSummary("p1") as any;
    expect(latest).toBeDefined();
    expect(latest.summary).toBe("Second summary");
    expect(latest.token_count).toBe(100);
  });

  it("should upsert entity ledger items", () => {
    const id1 = service.upsertEntityLedger({
      project_id: "p1",
      entity_type: "api_endpoint",
      entity_name: "/api/v1/users",
      description: "User creation"
    });
    
    const id2 = service.upsertEntityLedger({
      project_id: "p1",
      entity_type: "api_endpoint",
      entity_name: "/api/v1/users",
      description: "User creation (updated)"
    });
    
    expect(id1).toBe(id2);
    
    const entities = service.getEntityLedger("p1", "api_endpoint") as any[];
    expect(entities).toHaveLength(1);
    expect(entities[0].description).toBe("User creation (updated)");
  });

  it("should retrieve all entity ledger items for a project", () => {
    service.upsertEntityLedger({
      project_id: "p1",
      entity_type: "component",
      entity_name: "Button",
      description: "Reusable button"
    });
    
    service.upsertEntityLedger({
      project_id: "p1",
      entity_type: "db_schema",
      entity_name: "users",
      description: "Users table"
    });
    
    const all = service.getEntityLedger("p1") as any[];
    expect(all).toHaveLength(2);
  });
});
