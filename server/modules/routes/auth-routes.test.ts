import { describe, expect, it, beforeEach, afterAll } from "vitest";
import request from "supertest";
import express from "express";
import { DatabaseSync } from "node:sqlite";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
// @ts-ignore
import { registerAuthRoutes } from "./auth-routes.ts";

describe("Auth Routes", () => {
  let app: express.Express;
  let metaDb: DatabaseSync;
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aion-auth-routes-test-"));
    const metaDbPath = path.join(tmpDir, "meta.sqlite");
    metaDb = new DatabaseSync(metaDbPath);
    
    metaDb.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY, name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        created_at INTEGER DEFAULT (unixepoch()*1000)
      );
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
    `);

    app = express();
    app.use(express.json());
    
    // @ts-ignore
    registerAuthRoutes({ app, metaDb } as any);
  });

  afterAll(() => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch { /* ignore */ }
  });

  it("POST /api/auth/register should create a user and return a session", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "Test User", email: "test@example.com", password: "password123" });

    expect(res.status).toBe(200);
    expect(res.body.csrf_token).toBeDefined();
    expect(res.header["set-cookie"]).toBeDefined();
    expect(res.header["set-cookie"][0]).toContain("aion_session");

    const user = metaDb.prepare("SELECT * FROM users WHERE email = 'test@example.com'").get() as any;
    expect(user).toBeDefined();
    expect(user.name).toBe("Test User");
  });

  it("POST /api/auth/login should verify credentials and set cookie", async () => {
    // Register first
    await request(app)
      .post("/api/auth/register")
      .send({ name: "Test User", email: "test@example.com", password: "password123" });

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "test@example.com", password: "password123" });

    expect(res.status).toBe(200);
    expect(res.body.csrf_token).toBeDefined();
    expect(res.header["set-cookie"]).toBeDefined();
  });

  it("GET /api/auth/me should return session status", async () => {
    const regRes = await request(app)
      .post("/api/auth/register")
      .send({ name: "Test User", email: "test@example.com", password: "password123" });
    
    const cookie = regRes.header["set-cookie"];

    const res = await request(app)
      .get("/api/auth/me")
      .set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("authenticated");
    expect(res.body.user.email).toBe("test@example.com");
  });

  it("POST /api/auth/register should fail for duplicate email", async () => {
    await request(app)
      .post("/api/auth/register")
      .send({ name: "User 1", email: "dup@example.com", password: "password123" });

    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "User 2", email: "dup@example.com", password: "password456" });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("email_already_exists");
  });

  it("GET /api/auth/has-users should return true if users exist", async () => {
    let res = await request(app).get("/api/auth/has-users");
    expect(res.body.hasUsers).toBe(false);

    await request(app)
      .post("/api/auth/register")
      .send({ name: "User 1", email: "test@example.com", password: "password123" });

    res = await request(app).get("/api/auth/has-users");
    expect(res.body.hasUsers).toBe(true);
  });

  it("POST /api/auth/logout should clear session", async () => {
    const regRes = await request(app)
      .post("/api/auth/register")
      .send({ name: "Test User", email: "test@example.com", password: "password123" });
    
    const cookie = regRes.header["set-cookie"];

    const logoutRes = await request(app)
      .post("/api/auth/logout")
      .set("Cookie", cookie);

    expect(logoutRes.status).toBe(200);
    expect(logoutRes.header["set-cookie"][0]).toContain("aion_session=;");

    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Cookie", cookie);
    
    expect(meRes.body.status).toBe("unauthenticated");
  });

  it("POST /api/auth/switch-org should update active org in session", async () => {
    // 1. Setup user and two orgs
    const regRes = await request(app)
      .post("/api/auth/register")
      .send({ name: "Test User", email: "switch@example.com", password: "password123" });
    const cookie = regRes.header["set-cookie"];
    const userId = metaDb.prepare("SELECT id FROM users WHERE email = 'switch@example.com'").get() as any;

    metaDb.prepare("INSERT INTO orgs (id, name, db_path, created_by) VALUES (?, ?, ?, ?)").run("org-1", "Org 1", "path-1", userId.id);
    metaDb.prepare("INSERT INTO orgs (id, name, db_path, created_by) VALUES (?, ?, ?, ?)").run("org-2", "Org 2", "path-2", userId.id);
    metaDb.prepare("INSERT INTO org_members (user_id, org_id, role) VALUES (?, ?, ?)").run(userId.id, "org-1", "owner");
    metaDb.prepare("INSERT INTO org_members (user_id, org_id, role) VALUES (?, ?, ?)").run(userId.id, "org-2", "owner");

    // 2. Switch to org-2
    const res = await request(app)
      .post("/api/auth/switch-org")
      .set("Cookie", cookie)
      .send({ orgId: "org-2" });

    expect(res.status).toBe(200);

    // 3. Verify in /api/auth/me
    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Cookie", cookie);
    
    expect(meRes.body.activeOrg.id).toBe("org-2");
  });
});
