// server/connectors/qa-tracker/qa-agent-tools.ts
import type { DatabaseSync } from 'node:sqlite'
import { createQATracker } from './qa-tracker.js'

export function buildQATools(agentId: string, db: DatabaseSync) {
  const tracker = createQATracker(db)
  return {
    async record_test_run(params: { suiteName: string; passed: number; failed: number; skipped?: number; durationMs?: number; taskId?: string }) {
      return tracker.recordRun({ ...params, skipped: params.skipped ?? 0, agentId })
    },
    async get_test_summary() {
      return tracker.getSummary()
    },
    async get_recent_runs(params: { limit?: number } = {}) {
      return { runs: tracker.getRecent(params.limit ?? 10) }
    },
  }
}
