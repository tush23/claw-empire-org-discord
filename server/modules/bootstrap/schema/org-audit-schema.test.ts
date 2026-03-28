// server/modules/bootstrap/schema/org-audit-schema.test.ts
import { describe, it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { applyOrgAuditSchema } from './org-audit-schema.ts'

describe('applyOrgAuditSchema', () => {
  it('creates org_action_log table', () => {
    const db = new DatabaseSync(':memory:')
    applyOrgAuditSchema(db)
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as any[]
    const names = tables.map((t) => t.name)
    expect(names).toContain('org_action_log')
    expect(names).toContain('org_performance_snapshots')
  })

  it('org_action_log has required columns', () => {
    const db = new DatabaseSync(':memory:')
    applyOrgAuditSchema(db)
    db.prepare("INSERT INTO org_action_log (id, actor_type, actor_id, action, entity_type, entity_id, metadata_json, created_at) VALUES ('1','agent','a1','task_started','task','t1','{}',0)").run()
    const row = db.prepare("SELECT * FROM org_action_log WHERE id = '1'").get() as any
    expect(row.actor_type).toBe('agent')
    expect(row.action).toBe('task_started')
  })
})
