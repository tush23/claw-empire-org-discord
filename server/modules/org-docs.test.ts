// server/modules/org-docs.test.ts
import { describe, it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { applyBaseSchema } from './bootstrap/schema/base-schema.ts'
import { generateOrgDocs } from './org-docs.ts'

function makeDb() {
  const db = new DatabaseSync(':memory:')
  applyBaseSchema(db)
  db.prepare("INSERT INTO departments (id,slug,name,name_ko,name_ja,name_zh,icon,color,description,sort_order) VALUES ('d1','dev','Dev','Dev','Dev','Dev','💻','#3b82f6','Builds software',1)").run()
  db.prepare("INSERT INTO agents (id,name,role,status,department_id) VALUES ('a1','Ada','senior','idle','d1')").run()
  return db
}

describe('generateOrgDocs', () => {
  it('returns markdown with departments section', () => {
    const db = makeDb()
    const md = generateOrgDocs(db)
    expect(md).toContain('# ')
    expect(md).toContain('Dev')
    expect(md).toContain('Ada')
  })

  it('includes generated timestamp', () => {
    const db = makeDb()
    const md = generateOrgDocs(db)
    expect(md).toMatch(/Generated:/)
  })
})
