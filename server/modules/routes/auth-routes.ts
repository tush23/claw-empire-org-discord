import { randomUUID } from "node:crypto";
import type { RuntimeContext } from "../../types/runtime-context.ts";
import {
  hashPassword,
  verifyPassword,
  issueSession,
  csrfTokenForSession,
  setSessionCookie,
  clearSessionCookie,
} from "../../security/session-helpers.ts";
import { parseCookies } from "../../security/auth.ts";

export function registerAuthRoutes(ctx: RuntimeContext): void {
  const { app, metaDb } = ctx;

  /**
   * POST /api/auth/register
   * Create a new user account and log in.
   */
  app.post("/api/auth/register", async (req, res) => {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: "missing_fields" });
    }

    try {
      const id = randomUUID();
      const password_hash = await hashPassword(password);

      metaDb.prepare(`
        INSERT INTO users (id, name, email, password_hash)
        VALUES (?, ?, ?, ?)
      `).run(id, name, email, password_hash);

      // Check if there's a legacy org to auto-assign
      const legacyOrg = metaDb.prepare("SELECT id FROM orgs WHERE id = 'legacy'").get() as { id: string } | undefined;
      const activeOrgId = legacyOrg?.id ?? null;

      if (activeOrgId) {
        metaDb.prepare(`
          INSERT INTO org_members (user_id, org_id, role)
          VALUES (?, ?, ?)
        `).run(id, activeOrgId, "owner");
      }

      const sessionId = issueSession(metaDb, id, activeOrgId);
      setSessionCookie(res, sessionId);

      res.json({ ok: true, csrf_token: csrfTokenForSession(sessionId) });
    } catch (err: any) {
      if (err.message?.includes("UNIQUE constraint failed: users.email")) {
        return res.status(400).json({ error: "email_already_exists" });
      }
      console.error("[AION] Registration failed:", err);
      res.status(500).json({ error: "internal_error" });
    }
  });

  /**
   * POST /api/auth/login
   * Verify credentials and start a session.
   */
  app.post("/api/auth/login", async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "missing_fields" });
    }

    const user = metaDb.prepare("SELECT * FROM users WHERE email = ?").get(email) as any;
    if (!user) {
      return res.status(401).json({ error: "invalid_credentials" });
    }

    const isValid = await verifyPassword(password, user.password_hash);
    if (!isValid) {
      return res.status(401).json({ error: "invalid_credentials" });
    }

    // Get last active org or first available
    const lastSession = metaDb.prepare("SELECT active_org_id FROM sessions WHERE user_id = ? ORDER BY last_seen_at DESC LIMIT 1").get(user.id) as any;
    let activeOrgId = lastSession?.active_org_id;

    if (!activeOrgId) {
      const firstOrg = metaDb.prepare("SELECT org_id FROM org_members WHERE user_id = ? LIMIT 1").get(user.id) as any;
      activeOrgId = firstOrg?.org_id ?? null;
    }

    const sessionId = issueSession(metaDb, user.id, activeOrgId);
    setSessionCookie(res, sessionId);

    res.json({ ok: true, csrf_token: csrfTokenForSession(sessionId) });
  });

  /**
   * GET /api/auth/me
   * Get current session and user info.
   */
  app.get("/api/auth/me", (req, res) => {
    const cookies = parseCookies(req.header("cookie"));
    const sessionId = cookies["aion_session"];

    if (!sessionId) {
      return res.json({ status: "unauthenticated" });
    }

    const session = metaDb.prepare(`
      SELECT s.*, u.name, u.email
      FROM sessions s
      JOIN users u ON s.user_id = u.id
      WHERE s.id = ? AND s.expires_at > ?
    `).get(sessionId, Date.now()) as any;

    if (!session) {
      clearSessionCookie(res);
      return res.json({ status: "unauthenticated" });
    }

    // Slide session expiry
    metaDb.prepare("UPDATE sessions SET last_seen_at = ? WHERE id = ?").run(Date.now(), sessionId);

    const userOrgs = metaDb.prepare(`
      SELECT o.id, o.name, o.tagline, m.role
      FROM orgs o
      JOIN org_members m ON o.id = m.org_id
      WHERE m.user_id = ?
    `).all(session.user_id) as any[];

    const activeOrg = userOrgs.find(o => o.id === session.active_org_id) || null;

    res.json({
      status: "authenticated",
      user: {
        id: session.user_id,
        name: session.name,
        email: session.email,
      },
      orgs: userOrgs,
      activeOrg,
      csrf_token: csrfTokenForSession(sessionId),
    });
  });

  /**
   * GET /api/auth/has-users
   * Checks if any users exist (to trigger initial registration).
   */
  app.get("/api/auth/has-users", (_req, res) => {
    const row = metaDb.prepare("SELECT COUNT(*) as cnt FROM users").get() as any;
    res.json({ hasUsers: row.cnt > 0 });
  });

  /**
   * POST /api/auth/logout
   */
  app.post("/api/auth/logout", (req, res) => {
    const cookies = parseCookies(req.header("cookie"));
    const sessionId = cookies["aion_session"];
    if (sessionId) {
      metaDb.prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  /**
   * POST /api/auth/switch-org
   * Switch the active organization for the current session.
   */
  app.post("/api/auth/switch-org", (req, res) => {
    const { orgId } = req.body;
    if (!orgId) {
      return res.status(400).json({ error: "missing_org_id" });
    }

    const cookies = parseCookies(req.header("cookie"));
    const sessionId = cookies["aion_session"];

    if (!sessionId) {
      return res.status(401).json({ error: "unauthorized" });
    }

    const session = metaDb.prepare("SELECT * FROM sessions WHERE id = ?").get(sessionId) as any;
    if (!session) {
      return res.status(401).json({ error: "unauthorized" });
    }

    // Verify membership
    const membership = metaDb.prepare("SELECT * FROM org_members WHERE user_id = ? AND org_id = ?").get(session.user_id, orgId);
    if (!membership) {
      return res.status(403).json({ error: "not_a_member" });
    }

    metaDb.prepare("UPDATE sessions SET active_org_id = ? WHERE id = ?").run(orgId, sessionId);

    res.json({ ok: true });
  });
}
