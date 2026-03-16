import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { createPromptEnrichmentService } from "./prompt-enrichment-tools.ts";

const ORIGINAL_CWD = process.cwd();

function createDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE agent_memories (
      id TEXT PRIMARY KEY,
      agent_id TEXT NOT NULL,
      memory_type TEXT NOT NULL,
      content TEXT NOT NULL,
      context_json TEXT,
      relevance_score REAL DEFAULT 1,
      created_at INTEGER DEFAULT (strftime('%s','now'))
    );
    CREATE TABLE agent_learning_patterns (
      id TEXT PRIMARY KEY,
      agent_id TEXT NOT NULL,
      description TEXT NOT NULL,
      pattern_type TEXT NOT NULL,
      frequency INTEGER DEFAULT 1,
      last_observed_at INTEGER DEFAULT (strftime('%s','now'))
    );
    CREATE TABLE agent_skills (
      id TEXT PRIMARY KEY,
      agent_id TEXT NOT NULL,
      skill_repo TEXT NOT NULL
    );
  `);
  return db;
}

describe("createPromptEnrichmentService", () => {
  afterEach(() => {
    process.chdir(ORIGINAL_CWD);
  });

  it("injects all assigned local skills into the enriched context", () => {
    const db = createDb();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "prompt-enrichment-test-"));

    try {
      const skillsDir = path.join(tmpDir, "skills");
      fs.mkdirSync(skillsDir, { recursive: true });
      fs.writeFileSync(path.join(skillsDir, "one.md"), "FIRST SKILL");
      fs.writeFileSync(path.join(skillsDir, "two.md"), "SECOND SKILL");
      process.chdir(tmpDir);

      db.prepare("INSERT INTO agent_skills (id, agent_id, skill_repo) VALUES (?, ?, ?)")
        .run("skill-1", "agent-1", "local/skills/one.md");
      db.prepare("INSERT INTO agent_skills (id, agent_id, skill_repo) VALUES (?, ?, ?)")
        .run("skill-2", "agent-1", "local/skills/two.md");

      const service = createPromptEnrichmentService({
        db,
        getRecentConversationContext: () => "",
      });

      const context = service.getEnrichedContext({ agentId: "agent-1" });

      expect(context).toContain("[Assigned Skill Directives]");
      expect(context).toContain("FIRST SKILL");
      expect(context).toContain("SECOND SKILL");
    } finally {
      db.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
