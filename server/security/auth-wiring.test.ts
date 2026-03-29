import { describe, expect, it, beforeEach, afterAll, vi } from "vitest";
import request from "supertest";
import express from "express";
import { DatabaseSync } from "node:sqlite";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
// @ts-ignore
import { installSecurityMiddleware } from "./auth.ts";
// @ts-ignore
import { requestDbStore } from "../db/request-db-proxy.ts";

describe("Security Middleware Wiring", () => {
  let app: express.Express;
  let metaDb: DatabaseSync;
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aion-auth-wiring-test-"));
    const metaDbPath = path.join(tmpDir, "meta.sqlite");
    metaDb = new DatabaseSync(metaDbPath);
    
    metaDb.exec(`
      CREATE TABLE users (id TEXT PRIMARY KEY);
      CREATE TABLE orgs (id TEXT PRIMARY KEY, db_path TEXT UNIQUE);
      CREATE TABLE sessions (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL, 
        active_org_id TEXT, expires_at INTEGER NOT NULL
      );
    `);

    metaDb.prepare("INSERT INTO users (id) VALUES (?)").run("user-1");
    const orgPath = path.join(tmpDir, "org-1.sqlite");
    metaDb.prepare("INSERT INTO orgs (id, db_path) VALUES (?, ?)").run("org-1", orgPath);
    metaDb.prepare("INSERT INTO sessions (id, user_id, active_org_id, expires_at) VALUES (?, ?, ?, ?)").run(
      "session-1", "user-1", "org-1", Date.now() + 100000
    );

    app = express();
    // @ts-ignore
    installSecurityMiddleware(app, { metaDb });

    app.get("/api/test-db", (req, res) => {
      const activeDb = requestDbStore.getStore();
      res.json({ hasDb: !!activeDb });
    });

    app.post("/api/test-db", (req, res) => {
      res.json({ ok: true });
    });
  });

  afterAll(() => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch { /* ignore */ }
  });

  it("should inject orgDb into requestDbStore for valid session", async () => {
    const res = await request(app)
      .get("/api/test-db")
      .set("Cookie", "aion_session=session-1");

    expect(res.status).toBe(200);
    expect(res.body.hasDb).toBe(true);
  });

  it("should return 403 for invalid CSRF token on POST route", async () => {
    const res = await request(app)
      .post("/api/test-db")
      .set("Cookie", "aion_session=session-1")
      .set("x-csrf-token", "wrong-token");

    expect(res.status).toBe(403);
    expect(res.body.error).toBe("csrf_mismatch");
  });

  it("should return 401 for invalid session on protected route", async () => {
    const res = await request(app)
      .get("/api/test-db")
      .set("Cookie", "aion_session=invalid");

    expect(res.status).toBe(401);
  });

  it("isIncomingMessageSessionAuthenticated should work for IncomingMessage", () => {
    // @ts-ignore
    const { isIncomingMessageSessionAuthenticated } = require("./auth.ts");
    
    const mockReq = {
      headers: {
        cookie: "aion_session=session-1"
      }
    };
    
    const result = isIncomingMessageSessionAuthenticated(mockReq, metaDb);
    expect(result).toBe(true);

    const mockReqInvalid = {
      headers: {
        cookie: "aion_session=invalid"
      }
    };
    const resultInvalid = isIncomingMessageSessionAuthenticated(mockReqInvalid, metaDb);
    expect(resultInvalid).toBe(false);
  });
});
