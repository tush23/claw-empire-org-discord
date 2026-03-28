// server/connectors/qa-tracker/qa-tracker.test.ts
import { describe, it, expect } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { applyDeptToolsSchema } from '../../modules/bootstrap/schema/dept-tools-schema.ts'
import { createQATracker } from './qa-tracker.ts'

function makeDb() {
  const db = new DatabaseSync(':memory:')
  applyDeptToolsSchema(db)
  return db
}

describe('QATracker', () => {
  it('records a test run', () => {
    const db = makeDb()
    const qa = createQATracker(db)
    const run = qa.recordRun({ suiteName: 'unit', passed: 42, failed: 2, skipped: 0, durationMs: 1200 })
    expect(run.id).toBeTruthy()
    const recent = qa.getRecent(5)
    expect(recent).toHaveLength(1)
    expect(recent[0].passed).toBe(42)
  })
})
