import { describe, expect, it, vi } from "vitest";
// @ts-ignore
import { hashPassword, verifyPassword, issueSession, csrfTokenForSession, setSessionCookie, clearSessionCookie } from "./session-helpers.ts";
import { DatabaseSync } from "node:sqlite";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";

describe("Session Helpers", () => {
  it("hashPassword and verifyPassword should work correctly", async () => {
    const password = "my-secret-password";
    const hash = await hashPassword(password);
    
    expect(hash).toBeDefined();
    expect(hash).not.toBe(password);
    expect(hash).toContain("scrypt:");
    
    const isValid = await verifyPassword(password, hash);
    expect(isValid).toBe(true);
    
    const isInvalid = await verifyPassword("wrong-password", hash);
    expect(isInvalid).toBe(false);
  });

  it("issueSession should create a session in metaDb", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aion-session-test-"));
    const metaDbPath = path.join(tmpDir, "meta.sqlite");
    const metaDb = new DatabaseSync(metaDbPath);
    
    metaDb.exec(`
      CREATE TABLE users (id TEXT PRIMARY KEY);
      CREATE TABLE sessions (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL, 
        active_org_id TEXT, expires_at INTEGER NOT NULL,
        last_seen_at INTEGER DEFAULT (unixepoch()*1000)
      );
      INSERT INTO users (id) VALUES ('user-1');
    `);

    const sessionId = issueSession(metaDb, "user-1", "org-1");
    expect(sessionId).toBeDefined();
    expect(sessionId.length).toBeGreaterThan(32);

    const session = metaDb.prepare("SELECT * FROM sessions WHERE id = ?").get(sessionId) as any;
    expect(session).toBeDefined();
    expect(session.user_id).toBe("user-1");
    expect(session.active_org_id).toBe("org-1");
    expect(session.expires_at).toBeGreaterThan(Date.now());

    metaDb.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("csrfTokenForSession should be consistent and secure", () => {
    const sessionId = "session-123";
    const token1 = csrfTokenForSession(sessionId);
    const token2 = csrfTokenForSession(sessionId);
    
    expect(token1).toBeDefined();
    expect(token1).toBe(token2);
    expect(token1).not.toBe(sessionId);
    
    const token3 = csrfTokenForSession("session-456");
    expect(token1).not.toBe(token3);
  });

  it("setSessionCookie should set cookie on response", () => {
    const res = {
      cookie: vi.fn()
    };
    // @ts-ignore
    setSessionCookie(res as any, "session-123");
    expect(res.cookie).toHaveBeenCalledWith("aion_session", "session-123", expect.any(Object));
  });

  it("clearSessionCookie should clear cookie on response", () => {
    const res = {
      clearCookie: vi.fn()
    };
    // @ts-ignore
    clearSessionCookie(res as any);
    expect(res.clearCookie).toHaveBeenCalledWith("aion_session");
  });
});
