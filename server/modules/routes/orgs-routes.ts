import { randomUUID } from "node:crypto";
import path from "node:path";
import type { RuntimeContext } from "../../types/runtime-context.ts";
import { getOrgDb, seedOrgDb } from "../../db/org-pool.ts";
import { DATA_DIR } from "../../config/runtime.ts";
import { parseCookies } from "../../security/auth.ts";

export function registerOrgsRoutes(ctx: RuntimeContext): void {
  const { app, metaDb } = ctx;
  const dataDir = (ctx as any).DATA_DIR ?? DATA_DIR;

  /**
   * POST /api/orgs
   * Create a new organization, its database file, and owner membership.
   */
  app.post("/api/orgs", (req, res) => {
    const { name, tagline } = req.body;
    if (!name) {
      return res.status(400).json({ error: "missing_org_name" });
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

    try {
      const orgId = randomUUID();
      const dbPath = path.join(dataDir, `aion-org-${orgId}.sqlite`);

      // 1. Create Org Record
      metaDb.prepare(`
        INSERT INTO orgs (id, name, tagline, db_path, created_by)
        VALUES (?, ?, ?, ?, ?)
      `).run(orgId, name, tagline || "", dbPath, session.user_id);

      // 2. Create Membership
      metaDb.prepare(`
        INSERT INTO org_members (user_id, org_id, role)
        VALUES (?, ?, ?)
      `).run(session.user_id, orgId, "owner");

      // 3. Initialize & Seed Org DB
      const orgDb = getOrgDb(dbPath);
      seedOrgDb(orgDb);

      // 4. Update session to use this org
      metaDb.prepare("UPDATE sessions SET active_org_id = ? WHERE id = ?").run(orgId, sessionId);

      res.json({ ok: true, org: { id: orgId, name } });
    } catch (err) {
      console.error("[AION] Failed to create organization:", err);
      res.status(500).json({ error: "internal_error" });
    }
  });

  /**
   * GET /api/org/status
   * Multi-tenant version: returns active org info.
   */
  app.get("/api/org/status", (req, res) => {
    const cookies = parseCookies(req.header("cookie"));
    const sessionId = cookies["aion_session"];

    if (!sessionId) {
      return res.json({ isConfigured: false, error: "no_session" });
    }

    const session = metaDb.prepare(`
      SELECT s.active_org_id, o.name
      FROM sessions s
      LEFT JOIN orgs o ON s.active_org_id = o.id
      WHERE s.id = ?
    `).get(sessionId) as any;

    if (!session || !session.active_org_id) {
      return res.json({ isConfigured: false });
    }

    res.json({
      isConfigured: true,
      activeOrgId: session.active_org_id,
      orgName: session.name,
    });
  });
}
