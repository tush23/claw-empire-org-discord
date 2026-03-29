import { randomBytes, scrypt, createHash } from "node:crypto";
import { promisify } from "node:util";
import type { DatabaseSync } from "node:sqlite";
import type { Response } from "express";

const scryptAsync = promisify(scrypt);

const SESSION_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const COOKIE_NAME = "aion_session";

/**
 * Hash a password using scrypt.
 * Format: scrypt:<N>:<r>:<p>:<salt-hex>:<hash-hex>
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt:16384:8:1:${salt}:${derivedKey.toString("hex")}`;
}

/**
 * Verify a password against a stored scrypt hash.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(":");
  if (parts.length !== 6 || parts[0] !== "scrypt") {
    return false;
  }

  const [_, n, r, p, salt, hash] = parts;
  const derivedKey = (await scryptAsync(password, salt, 64, {
    N: parseInt(n),
    r: parseInt(r),
    p: parseInt(p),
  })) as Buffer;

  return derivedKey.toString("hex") === hash;
}

/**
 * Issue a new session for a user and organization.
 * Returns the session ID.
 */
export function issueSession(metaDb: DatabaseSync, userId: string, activeOrgId: string | null): string {
  const sessionId = randomBytes(32).toString("hex");
  const expiresAt = Date.now() + SESSION_EXPIRY_MS;

  metaDb.prepare(`
    INSERT INTO sessions (id, user_id, active_org_id, expires_at)
    VALUES (?, ?, ?, ?)
  `).run(sessionId, userId, activeOrgId, expiresAt);

  return sessionId;
}

/**
 * Generates a CSRF token derived from the session ID.
 */
export function csrfTokenForSession(sessionId: string): string {
  return createHash("sha256")
    .update("csrf:" + sessionId)
    .digest("hex");
}

/**
 * Set the session cookie on the response.
 */
export function setSessionCookie(res: Response, sessionId: string): void {
  res.cookie(COOKIE_NAME, sessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: SESSION_EXPIRY_MS,
  });
}

/**
 * Clear the session cookie.
 */
export function clearSessionCookie(res: Response): void {
  res.clearCookie(COOKIE_NAME);
}
