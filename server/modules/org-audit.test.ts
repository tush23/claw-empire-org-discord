// server/modules/org-audit.test.ts
import { describe, it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { applyOrgAuditSchema } from './bootstrap/schema/org-audit-schema.ts'
import { createOrgAudit } from './org-audit.ts'

function makeDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  applyOrgAuditSchema(db)
  return db
}

describe('writeAction', () => {
  it('inserts a row into org_action_log', () => {
    const db = makeDb()
    const audit = createOrgAudit(db)
    audit.writeAction({ actorType: 'agent', actorId: 'a1', action: 'task_started', entityType: 'task', entityId: 't1' })
    const rows = db.prepare("SELECT * FROM org_action_log").all() as any[]
    expect(rows).toHaveLength(1)
    expect(rows[0].action).toBe('task_started')
    expect(rows[0].actor_id).toBe('a1')
  })

  it('getRecent returns latest actions desc', async () => {
    const db = makeDb()
    const audit = createOrgAudit(db)
    audit.writeAction({ actorType: 'system', action: 'server_started' })
    await new Promise(resolve => setTimeout(resolve, 2))
    audit.writeAction({ actorType: 'agent', actorId: 'a2', action: 'task_completed', entityType: 'task', entityId: 't2' })
    const recent = audit.getRecent(10)
    expect(recent).toHaveLength(2)
    expect(recent[0].action).toBe('task_completed')
  })
})
