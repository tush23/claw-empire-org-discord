// server/connectors/system-health/system-health-agent-tools.ts
import type { DatabaseSync } from 'node:sqlite'
import { createSystemHealth } from './system-health.js'

export function buildOpsTools(_agentId: string, db: DatabaseSync) {
  const health = createSystemHealth(db)
  return {
    async get_system_health() {
      return health.snapshot()
    },
    async get_latest_health_snapshot() {
      return health.getLatest() ?? { error: 'No snapshots yet' }
    },
  }
}
