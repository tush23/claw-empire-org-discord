// server/modules/org-audit.ts
import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'

interface WriteActionInput {
  actorType: 'ceo' | 'agent' | 'system' | 'connector'
  actorId?: string
  action: string
  entityType?: string
  entityId?: string
  metadata?: Record<string, unknown>
}

export function createOrgAudit(db: DatabaseSync) {
  const insert = db.prepare(`
    INSERT INTO org_action_log (id, actor_type, actor_id, action, entity_type, entity_id, metadata_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)

  return {
    writeAction(input: WriteActionInput): void {
      insert.run(
        randomUUID(),
        input.actorType,
        input.actorId ?? null,
        input.action,
        input.entityType ?? null,
        input.entityId ?? null,
        JSON.stringify(input.metadata ?? {}),
        Date.now(),
      )
    },

    getRecent(limit = 50): any[] {
      return db.prepare(
        "SELECT * FROM org_action_log ORDER BY created_at DESC LIMIT ?"
      ).all(limit) as any[]
    },
  }
}
