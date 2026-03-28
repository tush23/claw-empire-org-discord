// server/connectors/qa-tracker/qa-tracker.ts
import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'

interface TestRunInput {
  taskId?: string; agentId?: string; suiteName: string
  passed: number; failed: number; skipped: number; durationMs?: number; outputJson?: Record<string, unknown>
}

export function createQATracker(db: DatabaseSync) {
  const insert = db.prepare(`
    INSERT INTO qa_test_runs (id, task_id, agent_id, suite_name, passed, failed, skipped, duration_ms, status, output_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  return {
    recordRun(input: TestRunInput): { id: string } {
      const id = randomUUID()
      const status = input.failed > 0 ? 'failed' : 'passed'
      insert.run(id, input.taskId ?? null, input.agentId ?? null, input.suiteName,
        input.passed, input.failed, input.skipped, input.durationMs ?? null,
        status, JSON.stringify(input.outputJson ?? {}), Date.now())
      return { id }
    },

    getRecent(limit = 20): any[] {
      return db.prepare("SELECT * FROM qa_test_runs ORDER BY created_at DESC LIMIT ?").all(limit) as any[]
    },

    getSummary(): { total: number; passed: number; failed: number; passRate: number } {
      const row = db.prepare(
        "SELECT COUNT(*) as total, SUM(CASE WHEN status='passed' THEN 1 ELSE 0 END) as passed, SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) as failed FROM qa_test_runs"
      ).get() as any
      const total = row.total ?? 0
      const passed = row.passed ?? 0
      return { total, passed, failed: row.failed ?? 0, passRate: total > 0 ? Math.round((passed / total) * 100) : 0 }
    },
  }
}
