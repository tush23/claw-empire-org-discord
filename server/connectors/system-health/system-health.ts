// server/connectors/system-health/system-health.ts
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import os from 'node:os'

export function createSystemHealth(db: DatabaseSync) {
  const insert = db.prepare(`
    INSERT INTO ops_health_snapshots (id, snapshot_at, cpu_percent, mem_used_mb, mem_total_mb, process_count, metadata_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)

  return {
    snapshot(): Record<string, unknown> {
      const totalMem = os.totalmem() / 1024 / 1024
      const freeMem = os.freemem() / 1024 / 1024
      const usedMem = totalMem - freeMem
      const cpus = os.cpus()
      const snap = {
        cpuCount: cpus.length, cpuModel: cpus[0]?.model ?? 'unknown',
        memUsedMb: Math.round(usedMem), memTotalMb: Math.round(totalMem),
        uptimeSeconds: Math.round(os.uptime()), platform: os.platform(), arch: os.arch(),
      }
      insert.run(randomUUID(), Date.now(), null, Math.round(usedMem), Math.round(totalMem), null, JSON.stringify(snap))
      return snap
    },

    getLatest(): any {
      return db.prepare("SELECT * FROM ops_health_snapshots ORDER BY snapshot_at DESC LIMIT 1").get()
    },
  }
}
