import { describe, expect, it, beforeEach, afterAll } from "vitest";
import request from "supertest";
import express from "express";
import { DatabaseSync } from "node:sqlite";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
// @ts-ignore
import { registerOrgsRoutes } from "./orgs-routes.ts";

describe("Organization Routes", () => {
  let app: express.Express;
  let metaDb: DatabaseSync;
  let tmpDir: string;
  let dataDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aion-orgs-routes-test-"));
    dataDir = path.join(tmpDir, "data");
    fs.mkdirSync(dataDir, { recursive: true });
    
    const metaDbPath = path.join(dataDir, "meta.sqlite");
    metaDb = new DatabaseSync(metaDbPath);
    
    metaDb.exec(`
      CREATE TABLE users (id TEXT PRIMARY KEY);
      CREATE TABLE orgs (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, tagline TEXT DEFAULT '',
        db_path TEXT NOT NULL UNIQUE, created_by TEXT NOT NULL,
        created_at INTEGER DEFAULT (unixepoch()*1000)
      );
      CREATE TABLE org_members (
        user_id TEXT REFERENCES users(id), org_id TEXT REFERENCES orgs(id), role TEXT,
        PRIMARY KEY (user_id, org_id)
      );
      CREATE TABLE sessions (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL, 
        active_org_id TEXT, expires_at INTEGER NOT NULL,
        last_seen_at INTEGER DEFAULT (unixepoch()*1000)
      );
      INSERT INTO users (id) VALUES ('user-1');
      INSERT INTO sessions (id, user_id, active_org_id, expires_at) 
      VALUES ('session-1', 'user-1', NULL, ${Date.now() + 100000});
    `);

    app = express();
    app.use(express.json());
    
    // @ts-ignore
    registerOrgsRoutes({ app, metaDb, DATA_DIR: dataDir } as any);
  });

  afterAll(() => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch { /* ignore */ }
  });

  it("POST /api/orgs should create a new organization and DB file", async () => {
    const res = await request(app)
      .post("/api/orgs")
      .set("Cookie", "aion_session=session-1")
      .send({ name: "New Org", tagline: "Our new vision" });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.org.id).toBeDefined();

    // Verify DB file exists
    const orgId = res.body.org.id;
    const dbPath = path.join(dataDir, `aion-org-${orgId}.sqlite`);
    expect(fs.existsSync(dbPath)).toBe(true);

    // Verify membership
    const member = metaDb.prepare("SELECT * FROM org_members WHERE user_id = 'user-1' AND org_id = ?").get(orgId);
    expect(member).toBeDefined();
  });

  it("GET /api/org/status should return multi-tenant status", async () => {
    // 1. Create org first
    const createRes = await request(app)
      .post("/api/orgs")
      .set("Cookie", "aion_session=session-1")
      .send({ name: "New Org" });
    
    const orgId = createRes.body.org.id;

    // 2. Check status
    const res = await request(app)
      .get("/api/org/status")
      .set("Cookie", "aion_session=session-1");

    expect(res.status).toBe(200);
    expect(res.body.isConfigured).toBe(true);
    expect(res.body.activeOrgId).toBe(orgId);
  });
});
