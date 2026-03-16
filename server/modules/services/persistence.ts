import { randomUUID } from "node:crypto";

export interface ProjectSummaryPayload {
  project_id: string;
  summary: string;
  context_window_snapshot?: string;
  token_count?: number;
}

export interface EntityLedgerPayload {
  project_id: string;
  entity_type: 'component' | 'api_endpoint' | 'db_schema' | 'tech_decision';
  entity_name: string;
  description: string;
  metadata_json?: any;
}

export function createPersistenceService(db: any) {
  // Project Summaries
  function saveProjectSummary(payload: ProjectSummaryPayload) {
    const id = randomUUID();
    db.prepare(
      `INSERT INTO project_summaries (id, project_id, summary, context_window_snapshot, token_count)
       VALUES (?, ?, ?, ?, ?)`
    ).run(id, payload.project_id, payload.summary, payload.context_window_snapshot || null, payload.token_count || null);
    return id;
  }

  function getLatestProjectSummary(projectId: string) {
    return db.prepare(
      `SELECT * FROM project_summaries WHERE project_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1`
    ).get(projectId);
  }

  // Entity Ledger
  function upsertEntityLedger(payload: EntityLedgerPayload) {
    const existing = db.prepare(
      `SELECT id FROM entity_ledger WHERE project_id = ? AND entity_type = ? AND entity_name = ?`
    ).get(payload.project_id, payload.entity_type, payload.entity_name);

    if (existing) {
      db.prepare(
        `UPDATE entity_ledger 
         SET description = ?, metadata_json = ?, updated_at = (unixepoch()*1000) 
         WHERE id = ?`
      ).run(payload.description, payload.metadata_json ? JSON.stringify(payload.metadata_json) : null, existing.id);
      return existing.id;
    } else {
      const id = randomUUID();
      db.prepare(
        `INSERT INTO entity_ledger (id, project_id, entity_type, entity_name, description, metadata_json)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(id, payload.project_id, payload.entity_type, payload.entity_name, payload.description, payload.metadata_json ? JSON.stringify(payload.metadata_json) : null);
      return id;
    }
  }

  function getEntityLedger(projectId: string, entityType?: string) {
    if (entityType) {
      return db.prepare(
        `SELECT * FROM entity_ledger WHERE project_id = ? AND entity_type = ? ORDER BY entity_name ASC`
      ).all(projectId, entityType);
    }
    return db.prepare(
      `SELECT * FROM entity_ledger WHERE project_id = ? ORDER BY entity_type ASC, entity_name ASC`
    ).all(projectId);
  }

  return { 
    saveProjectSummary, 
    getLatestProjectSummary, 
    upsertEntityLedger, 
    getEntityLedger 
  };
}
